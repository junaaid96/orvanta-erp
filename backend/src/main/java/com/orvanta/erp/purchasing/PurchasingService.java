package com.orvanta.erp.purchasing;

import com.orvanta.erp.settings.SettingsService;
import com.orvanta.erp.accounting.Accounts;
import com.orvanta.erp.accounting.LedgerService;
import com.orvanta.erp.accounting.LedgerService.Posting;
import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.common.CurrentUser;
import com.orvanta.erp.common.DocumentNumberService;
import com.orvanta.erp.common.Money;
import com.orvanta.erp.common.NotFoundException;
import com.orvanta.erp.inventory.InventoryService;
import com.orvanta.erp.inventory.InventoryService.StockRef;
import com.orvanta.erp.inventory.MovementType;
import com.orvanta.erp.inventory.Product;
import com.orvanta.erp.inventory.ProductRepository;
import com.orvanta.erp.inventory.WarehouseRepository;
import com.orvanta.erp.common.events.DomainEvents.PurchaseOrderApproved;
import com.orvanta.erp.common.events.DomainEvents.PurchaseOrderSubmitted;
import org.springframework.context.ApplicationEventPublisher;
import com.orvanta.erp.partners.Supplier;
import com.orvanta.erp.partners.SupplierRepository;
import com.orvanta.erp.purchasing.PurchasingDtos.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Procure-to-pay: PO → approval (above threshold) → goods receipt (stock in + AP) → supplier payment.
 */
@Service
@Transactional
public class PurchasingService {
    private final PurchaseOrderRepository orders;
    private final GoodsReceiptRepository receipts;
    private final SupplierPaymentRepository payments;
    private final SupplierRepository suppliers;
    private final ProductRepository products;
    private final WarehouseRepository warehouses;
    private final InventoryService inventory;
    private final LedgerService ledger;
    private final DocumentNumberService numbers;
    private final AuditService audit;
    private final ApplicationEventPublisher events;
    private final SettingsService settings;

    public PurchasingService(PurchaseOrderRepository orders, GoodsReceiptRepository receipts, SupplierPaymentRepository payments,
                             SupplierRepository suppliers, ProductRepository products, WarehouseRepository warehouses,
                             InventoryService inventory, LedgerService ledger, DocumentNumberService numbers, AuditService audit,
                             ApplicationEventPublisher events,
                             SettingsService settings) {
        this.orders = orders;
        this.receipts = receipts;
        this.payments = payments;
        this.suppliers = suppliers;
        this.products = products;
        this.warehouses = warehouses;
        this.inventory = inventory;
        this.ledger = ledger;
        this.numbers = numbers;
        this.audit = audit;
        this.events = events;
        this.settings = settings;
    }

    public BigDecimal approvalThreshold() {
        return settings.approvalThreshold();
    }

    public PurchaseOrder create(PurchaseOrderRequest req) {
        PurchaseOrder o = new PurchaseOrder();
        o.setNumber(numbers.next("PO"));
        o.setCreatedBy(CurrentUser.username());
        apply(o, req);
        orders.save(o);
        audit.record("CREATED", "PurchaseOrder", o.getId(), "Created %s with %s for %s".formatted(o.getNumber(), o.getSupplier().getName(), o.getTotal()));
        return o;
    }

    public PurchaseOrder update(Long id, PurchaseOrderRequest req) {
        PurchaseOrder o = find(id);
        if (o.getStatus() != PurchaseOrderStatus.DRAFT && o.getStatus() != PurchaseOrderStatus.REJECTED) {
            throw new BusinessException("Only draft or rejected purchase orders can be edited");
        }
        apply(o, req);
        o.setStatus(PurchaseOrderStatus.DRAFT);
        audit.record("UPDATED", "PurchaseOrder", o.getId(), "Edited %s, total %s".formatted(o.getNumber(), o.getTotal()));
        return o;
    }

    private void apply(PurchaseOrder o, PurchaseOrderRequest req) {
        Supplier s = suppliers.findById(req.supplierId()).orElseThrow(() -> new NotFoundException("Supplier", req.supplierId()));
        o.setSupplier(s);
        o.setWarehouse(warehouses.findById(req.warehouseId()).orElseThrow(() -> new NotFoundException("Warehouse", req.warehouseId())));
        o.setOrderDate(req.orderDate() == null ? LocalDate.now() : req.orderDate());
        o.setExpectedDate(req.expectedDate() == null ? o.getOrderDate().plusDays(s.getLeadTimeDays()) : req.expectedDate());
        o.setNotes(req.notes());
        o.getLines().clear();
        BigDecimal total = BigDecimal.ZERO;
        for (LineRequest lr : req.lines()) {
            Product p = products.findById(lr.productId()).orElseThrow(() -> new NotFoundException("Product", lr.productId()));
            PurchaseOrderLine line = new PurchaseOrderLine();
            line.setOrder(o);
            line.setProduct(p);
            line.setQuantity(lr.quantity());
            line.setUnitCost(Money.round(lr.unitCost()));
            line.setLineTotal(Money.round(line.getUnitCost().multiply(BigDecimal.valueOf(lr.quantity()))));
            total = total.add(line.getLineTotal());
            o.getLines().add(line);
        }
        o.setSubtotal(Money.round(total));
        o.setTotal(Money.round(total));
        o.setRequiresApproval(o.getTotal().compareTo(approvalThreshold()) > 0);
    }

    /** Submits a PO. Orders above the approval threshold go to managers for approval; others are auto-approved. */
    public PurchaseOrder submit(Long id) {
        PurchaseOrder o = find(id);
        if (o.getStatus() != PurchaseOrderStatus.DRAFT) {
            throw new BusinessException("Only draft purchase orders can be submitted");
        }
        // Re-evaluated at submission so a threshold change in Settings applies to drafts too.
        BigDecimal approvalThreshold = approvalThreshold();
        o.setRequiresApproval(o.getTotal().compareTo(approvalThreshold) > 0);
        if (o.isRequiresApproval()) {
            o.setStatus(PurchaseOrderStatus.PENDING_APPROVAL);
            audit.record("SUBMITTED", "PurchaseOrder", o.getId(), "%s submitted for approval (total %s > threshold %s)".formatted(o.getNumber(), o.getTotal(), approvalThreshold));
            events.publishEvent(new PurchaseOrderSubmitted(o.getId(), o.getNumber(), o.getCreatedBy(), o.getTotal(), o.getSupplier().getName()));
        } else {
            o.setStatus(PurchaseOrderStatus.APPROVED);
            o.setApprovedBy("auto");
            o.setApprovedAt(Instant.now());
            audit.record("APPROVED", "PurchaseOrder", o.getId(), "%s auto-approved (below threshold %s)".formatted(o.getNumber(), approvalThreshold));
        }
        return o;
    }

    public PurchaseOrder approve(Long id) {
        PurchaseOrder o = find(id);
        if (o.getStatus() != PurchaseOrderStatus.PENDING_APPROVAL) {
            throw new BusinessException("Purchase order is not waiting for approval");
        }
        if (o.getCreatedBy().equalsIgnoreCase(CurrentUser.username()) && !CurrentUser.hasRole("ADMIN")) {
            throw new BusinessException("Segregation of duties: you cannot approve your own purchase order");
        }
        o.setStatus(PurchaseOrderStatus.APPROVED);
        o.setApprovedBy(CurrentUser.username());
        o.setApprovedAt(Instant.now());
        audit.record("APPROVED", "PurchaseOrder", o.getId(), "Approved " + o.getNumber());
        events.publishEvent(new PurchaseOrderApproved(o.getId(), o.getNumber(), CurrentUser.username()));
        return o;
    }

    public PurchaseOrder reject(Long id, String reason) {
        PurchaseOrder o = find(id);
        if (o.getStatus() != PurchaseOrderStatus.PENDING_APPROVAL) {
            throw new BusinessException("Purchase order is not waiting for approval");
        }
        o.setStatus(PurchaseOrderStatus.REJECTED);
        audit.record("REJECTED", "PurchaseOrder", o.getId(), "Rejected %s: %s".formatted(o.getNumber(), reason == null ? "no reason" : reason));
        return o;
    }

    public PurchaseOrder cancel(Long id) {
        PurchaseOrder o = find(id);
        if (!EnumSet.of(PurchaseOrderStatus.DRAFT, PurchaseOrderStatus.PENDING_APPROVAL, PurchaseOrderStatus.APPROVED,
                PurchaseOrderStatus.REJECTED).contains(o.getStatus())) {
            throw new BusinessException("Purchase orders with received goods cannot be cancelled");
        }
        o.setStatus(PurchaseOrderStatus.CANCELLED);
        audit.record("CANCELLED", "PurchaseOrder", o.getId(), "Cancelled " + o.getNumber());
        return o;
    }

    public GoodsReceipt receive(Long id, ReceiveRequest req) {
        PurchaseOrder o = find(id);
        if (o.getStatus() != PurchaseOrderStatus.APPROVED && o.getStatus() != PurchaseOrderStatus.PARTIALLY_RECEIVED) {
            throw new BusinessException("Goods can only be received on approved purchase orders (status is %s)".formatted(o.getStatus()));
        }
        LocalDate date = req.receiptDate() == null ? LocalDate.now() : req.receiptDate();
        Map<Long, PurchaseOrderLine> byId = o.getLines().stream().collect(Collectors.toMap(PurchaseOrderLine::getId, Function.identity()));
        GoodsReceipt r = new GoodsReceipt();
        r.setNumber(numbers.next("GRN"));
        r.setPurchaseOrder(o);
        r.setReceiptDate(date);
        r.setNotes(req.notes());
        r.setCreatedBy(CurrentUser.username());
        BigDecimal value = BigDecimal.ZERO;
        StockRef ref = new StockRef("GOODS_RECEIPT", r.getNumber(), date, "Received on " + o.getNumber());
        for (ReceiveLine rl : req.lines()) {
            if (rl.quantity() == 0) {
                continue;
            }
            PurchaseOrderLine line = byId.get(rl.lineId());
            if (line == null) {
                throw new BusinessException("Line %d does not belong to %s".formatted(rl.lineId(), o.getNumber()));
            }
            int open = line.getQuantity() - line.getReceivedQty();
            if (rl.quantity() > open) {
                throw new BusinessException("Cannot receive %d of %s: only %d outstanding".formatted(rl.quantity(), line.getProduct().getSku(), open));
            }
            line.setReceivedQty(line.getReceivedQty() + rl.quantity());
            inventory.receive(line.getProduct(), o.getWarehouse(), rl.quantity(), line.getUnitCost(), MovementType.RECEIPT, ref);
            GoodsReceipt.Line gl = new GoodsReceipt.Line();
            gl.setReceipt(r);
            gl.setProduct(line.getProduct());
            gl.setQuantity(rl.quantity());
            gl.setUnitCost(line.getUnitCost());
            r.getLines().add(gl);
            value = value.add(line.getUnitCost().multiply(BigDecimal.valueOf(rl.quantity())));
        }
        if (r.getLines().isEmpty()) {
            throw new BusinessException("Enter a quantity for at least one line");
        }
        r.setTotal(Money.round(value));
        receipts.save(r);
        o.setReceivedValue(o.getReceivedValue().add(r.getTotal()));
        boolean complete = o.getLines().stream().allMatch(l -> l.getReceivedQty() >= l.getQuantity());
        o.setStatus(complete ? PurchaseOrderStatus.RECEIVED : PurchaseOrderStatus.PARTIALLY_RECEIVED);
        ledger.post(date, "Goods received %s on %s from %s".formatted(r.getNumber(), o.getNumber(), o.getSupplier().getName()),
                "GOODS_RECEIPT", r.getNumber(), new Posting().dr(Accounts.INVENTORY, r.getTotal()).cr(Accounts.AP, r.getTotal()));
        audit.record("RECEIVED", "PurchaseOrder", o.getId(), "%s received goods worth %s (%s)".formatted(o.getNumber(), r.getTotal(), r.getNumber()));
        return r;
    }

    public SupplierPayment pay(Long id, SupplierPaymentRequest req) {
        PurchaseOrder o = find(id);
        BigDecimal payable = o.getReceivedValue().subtract(o.getAmountPaid());
        BigDecimal amount = Money.round(req.amount());
        if (amount.compareTo(payable) > 0) {
            throw new BusinessException("Payment %s exceeds the amount payable %s (you can only pay for received goods)".formatted(amount, payable));
        }
        LocalDate date = req.paymentDate() == null ? LocalDate.now() : req.paymentDate();
        SupplierPayment p = new SupplierPayment();
        p.setNumber(numbers.next("PAY"));
        p.setPurchaseOrder(o);
        p.setSupplier(o.getSupplier());
        p.setPaymentDate(date);
        p.setAmount(amount);
        p.setMethod(req.method());
        p.setReference(req.reference());
        p.setCreatedBy(CurrentUser.username());
        payments.save(p);
        o.setAmountPaid(o.getAmountPaid().add(amount));
        ledger.post(date, "Supplier payment %s to %s for %s".formatted(p.getNumber(), o.getSupplier().getName(), o.getNumber()),
                "SUPPLIER_PAYMENT", p.getNumber(), new Posting().dr(Accounts.AP, amount).cr(Accounts.forMethod(req.method()), amount));
        audit.record("PAYMENT", "PurchaseOrder", o.getId(), "Paid %s via %s (%s)".formatted(amount, req.method(), p.getNumber()));
        return p;
    }

    @Transactional(readOnly = true)
    public PurchaseOrder find(Long id) {
        return orders.findDetailed(id).orElseThrow(() -> new NotFoundException("Purchase order", id));
    }

    static LineView lineView(PurchaseOrderLine l) {
        return new LineView(l.getId(), l.getProduct().getId(), l.getProduct().getSku(), l.getProduct().getName(), l.getProduct().getUnit(),
                l.getQuantity(), l.getReceivedQty(), l.getUnitCost(), l.getLineTotal());
    }

    static PurchaseOrderSummary summary(PurchaseOrder o) {
        return new PurchaseOrderSummary(o.getId(), o.getNumber(), o.getSupplier().getId(), o.getSupplier().getName(), o.getWarehouse().getCode(),
                o.getOrderDate(), o.getExpectedDate(), o.getStatus(), o.getTotal(), o.getReceivedValue(), o.getAmountPaid(),
                o.getReceivedValue().subtract(o.getAmountPaid()), o.isRequiresApproval(), o.getCreatedBy());
    }

    @Transactional(readOnly = true)
    public PurchaseOrderView view(PurchaseOrder o) {
        var rv = receipts.findByPurchaseOrder(o.getId()).stream().map(r -> new ReceiptView(r.getId(), r.getNumber(), r.getReceiptDate(), r.getTotal(),
                r.getNotes(), r.getCreatedBy(), r.getLines().stream().map(l -> new LineView(l.getId(), l.getProduct().getId(), l.getProduct().getSku(),
                l.getProduct().getName(), l.getProduct().getUnit(), l.getQuantity(), l.getQuantity(), l.getUnitCost(),
                Money.round(l.getUnitCost().multiply(BigDecimal.valueOf(l.getQuantity()))))).toList())).toList();
        var pv = payments.findByPurchaseOrderIdOrderByIdAsc(o.getId()).stream().map(p -> new SupplierPaymentView(p.getId(), p.getNumber(),
                p.getPaymentDate(), p.getAmount(), p.getMethod(), p.getReference(), p.getCreatedBy())).toList();
        return new PurchaseOrderView(summary(o), o.getWarehouse().getId(), o.getSubtotal(), o.getNotes(), o.getApprovedBy(), o.getApprovedAt(),
                o.getCreatedAt(), o.getLines().stream().map(PurchasingService::lineView).toList(), rv, pv, o.getVersion());
    }
}
