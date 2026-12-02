package com.orvanta.erp.inventory;

import com.orvanta.erp.accounting.Accounts;
import com.orvanta.erp.accounting.LedgerService;
import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.common.CurrentUser;
import com.orvanta.erp.common.Money;
import com.orvanta.erp.common.NotFoundException;
import com.orvanta.erp.common.events.DomainEvents.LowStockDetected;
import org.springframework.context.ApplicationEventPublisher;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Perpetual inventory with weighted-average costing. Every quantity change is recorded as a stock movement.
 */
@Service
public class InventoryService {
    private final ProductRepository products;
    private final WarehouseRepository warehouses;
    private final StockLevelRepository levels;
    private final StockMovementRepository movements;
    private final LedgerService ledger;
    private final AuditService audit;
    private final ApplicationEventPublisher events;

    public InventoryService(ProductRepository products, WarehouseRepository warehouses, StockLevelRepository levels,
                            StockMovementRepository movements, LedgerService ledger, AuditService audit,
                            ApplicationEventPublisher events) {
        this.products = products;
        this.warehouses = warehouses;
        this.levels = levels;
        this.movements = movements;
        this.ledger = ledger;
        this.audit = audit;
        this.events = events;
    }

    public record StockRef(String type, String number, LocalDate date, String note) {
    }

    private StockLevel lock(Product product, Warehouse warehouse) {
        return levels.lockFor(product.getId(), warehouse.getId()).orElseGet(() -> {
            StockLevel l = new StockLevel();
            l.setProduct(product);
            l.setWarehouse(warehouse);
            return levels.saveAndFlush(l);
        });
    }

    private void movement(Product p, Warehouse w, MovementType type, int qty, BigDecimal unitCost, StockRef ref) {
        StockMovement m = new StockMovement();
        m.setProduct(p);
        m.setWarehouse(w);
        m.setType(type);
        m.setQuantity(qty);
        m.setUnitCost(Money.round(unitCost));
        m.setReferenceType(ref.type());
        m.setReferenceNo(ref.number());
        m.setNote(ref.note());
        m.setMovementDate(ref.date());
        m.setCreatedBy(CurrentUser.username());
        movements.save(m);
    }

    /** Adds stock and re-computes the weighted average cost. Accounting is done by the caller. */
    @Transactional
    public void receive(Product p, Warehouse w, int qty, BigDecimal unitCost, MovementType type, StockRef ref) {
        if (qty <= 0) {
            throw new BusinessException("Quantity must be positive");
        }
        int onHand = levels.totalFor(p.getId());
        if (unitCost != null && unitCost.signum() > 0) {
            BigDecimal totalValue = p.getCostPrice().multiply(BigDecimal.valueOf(Math.max(onHand, 0)))
                    .add(unitCost.multiply(BigDecimal.valueOf(qty)));
            p.setCostPrice(totalValue.divide(BigDecimal.valueOf(Math.max(onHand, 0) + qty), 2, RoundingMode.HALF_UP));
        }
        StockLevel level = lock(p, w);
        level.setQuantity(level.getQuantity() + qty);
        movement(p, w, type, qty, unitCost == null ? p.getCostPrice() : unitCost, ref);
    }

    /** Removes stock and returns the cost value of the goods issued (for COGS). */
    @Transactional
    public BigDecimal issue(Product p, Warehouse w, int qty, StockRef ref) {
        if (qty <= 0) {
            throw new BusinessException("Quantity must be positive");
        }
        StockLevel level = lock(p, w);
        if (level.getQuantity() < qty) {
            throw new BusinessException("Not enough stock of %s in %s: available %d, requested %d"
                    .formatted(p.getSku(), w.getCode(), level.getQuantity(), qty));
        }
        level.setQuantity(level.getQuantity() - qty);
        movement(p, w, MovementType.SHIPMENT, -qty, p.getCostPrice(), ref);
        checkLowStock(p);
        return Money.round(p.getCostPrice().multiply(BigDecimal.valueOf(qty)));
    }

    @Transactional
    public void adjust(Long productId, Long warehouseId, int countedQty, String reason) {
        Product p = products.findById(productId).orElseThrow(() -> new NotFoundException("Product", productId));
        Warehouse w = warehouses.findById(warehouseId).orElseThrow(() -> new NotFoundException("Warehouse", warehouseId));
        if (countedQty < 0) {
            throw new BusinessException("Counted quantity cannot be negative");
        }
        StockLevel level = lock(p, w);
        int delta = countedQty - level.getQuantity();
        if (delta == 0) {
            return;
        }
        level.setQuantity(countedQty);
        StockRef ref = new StockRef("ADJUSTMENT", null, LocalDate.now(), reason);
        movement(p, w, MovementType.ADJUSTMENT, delta, p.getCostPrice(), ref);
        BigDecimal value = Money.round(p.getCostPrice().multiply(BigDecimal.valueOf(delta)));
        if (value.signum() != 0) {
            ledger.post(LocalDate.now(), "Stock adjustment %s @ %s: %s".formatted(p.getSku(), w.getCode(), reason), "ADJUSTMENT",
                    p.getSku(), new LedgerService.Posting().dr(Accounts.INVENTORY, value).cr(Accounts.INVENTORY_ADJUSTMENTS, value));
        }
        audit.record("ADJUSTED", "Product", p.getId(), "Stock of %s in %s set to %d (%+d): %s".formatted(p.getSku(), w.getCode(), countedQty, delta, reason));
        checkLowStock(p);
    }

    @Transactional
    public void transfer(Long productId, Long fromId, Long toId, int qty, String note) {
        if (fromId.equals(toId)) {
            throw new BusinessException("Source and destination warehouse must differ");
        }
        Product p = products.findById(productId).orElseThrow(() -> new NotFoundException("Product", productId));
        Warehouse from = warehouses.findById(fromId).orElseThrow(() -> new NotFoundException("Warehouse", fromId));
        Warehouse to = warehouses.findById(toId).orElseThrow(() -> new NotFoundException("Warehouse", toId));
        StockLevel src = lock(p, from);
        if (src.getQuantity() < qty) {
            throw new BusinessException("Not enough stock in %s (available %d)".formatted(from.getCode(), src.getQuantity()));
        }
        src.setQuantity(src.getQuantity() - qty);
        StockLevel dst = lock(p, to);
        dst.setQuantity(dst.getQuantity() + qty);
        StockRef ref = new StockRef("TRANSFER", from.getCode() + "→" + to.getCode(), LocalDate.now(), note);
        movement(p, from, MovementType.TRANSFER_OUT, -qty, p.getCostPrice(), ref);
        movement(p, to, MovementType.TRANSFER_IN, qty, p.getCostPrice(), ref);
        audit.record("TRANSFERRED", "Product", p.getId(), "Moved %d %s of %s from %s to %s".formatted(qty, p.getUnit(), p.getSku(), from.getCode(), to.getCode()));
    }

    public void checkLowStock(Product p) {
        int total = levels.totalFor(p.getId());
        if (total <= p.getReorderLevel()) {
            events.publishEvent(new LowStockDetected(p.getId(), p.getSku(), p.getName(), p.getUnit(), total, p.getReorderLevel()));
        }
    }
}
