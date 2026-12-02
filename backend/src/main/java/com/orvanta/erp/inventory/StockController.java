package com.orvanta.erp.inventory;

import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.common.Csv;
import com.orvanta.erp.common.NotFoundException;
import com.orvanta.erp.common.PageResponse;
import com.orvanta.erp.inventory.InventoryDtos.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Warehouses & stock")
@RestController
@RequestMapping("/api")
@Transactional(readOnly = true)
public class StockController {
    private final WarehouseRepository warehouses;
    private final CategoryRepository categories;
    private final StockMovementRepository movements;
    private final InventoryService inventory;
    private final AuditService audit;
    private final JdbcClient jdbc;

    public StockController(WarehouseRepository warehouses, CategoryRepository categories, StockMovementRepository movements,
                           InventoryService inventory, AuditService audit, JdbcClient jdbc) {
        this.warehouses = warehouses;
        this.categories = categories;
        this.movements = movements;
        this.inventory = inventory;
        this.audit = audit;
        this.jdbc = jdbc;
    }

    // ----- categories -----
    @GetMapping("/categories")
    public List<CategoryView> categories() {
        return jdbc.sql("""
                SELECT c.id, c.name, c.description, count(p.id) AS cnt FROM categories c
                LEFT JOIN products p ON p.category_id = c.id GROUP BY c.id ORDER BY c.name
                """).query((rs, n) -> new CategoryView(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getLong(4))).list();
    }

    @PostMapping("/categories")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','WAREHOUSE')")
    @Transactional
    public CategoryView createCategory(@Valid @RequestBody CategoryRequest req) {
        if (categories.findByNameIgnoreCase(req.name().trim()).isPresent()) {
            throw new BusinessException("Category already exists");
        }
        Category c = new Category();
        c.setName(req.name().trim());
        c.setDescription(req.description());
        categories.save(c);
        audit.record("CREATED", "Category", c.getId(), "Created category " + c.getName());
        return new CategoryView(c.getId(), c.getName(), c.getDescription(), 0);
    }

    // ----- warehouses -----
    @GetMapping("/warehouses")
    public List<WarehouseView> warehouses() {
        return jdbc.sql("""
                SELECT w.id, w.code, w.name, w.location, w.active,
                       count(s.id) FILTER (WHERE s.quantity > 0) AS skus,
                       coalesce(sum(s.quantity), 0) AS units,
                       coalesce(sum(s.quantity * p.cost_price), 0) AS value
                FROM warehouses w
                LEFT JOIN stock_levels s ON s.warehouse_id = w.id
                LEFT JOIN products p ON p.id = s.product_id
                GROUP BY w.id ORDER BY w.code
                """).query((rs, n) -> new WarehouseView(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4),
                rs.getBoolean(5), rs.getLong(6), rs.getLong(7), rs.getBigDecimal(8))).list();
    }

    @PostMapping("/warehouses")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    @Transactional
    public WarehouseView createWarehouse(@Valid @RequestBody WarehouseRequest req) {
        if (warehouses.existsByCodeIgnoreCase(req.code())) {
            throw new BusinessException("Warehouse code already exists");
        }
        Warehouse w = new Warehouse();
        apply(w, req);
        warehouses.save(w);
        audit.record("CREATED", "Warehouse", w.getId(), "Created warehouse %s %s".formatted(w.getCode(), w.getName()));
        return new WarehouseView(w.getId(), w.getCode(), w.getName(), w.getLocation(), w.isActive(), 0, 0, java.math.BigDecimal.ZERO);
    }

    @PutMapping("/warehouses/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    @Transactional
    public void updateWarehouse(@PathVariable Long id, @Valid @RequestBody WarehouseRequest req) {
        Warehouse w = warehouses.findById(id).orElseThrow(() -> new NotFoundException("Warehouse", id));
        apply(w, req);
        audit.record("UPDATED", "Warehouse", w.getId(), "Updated warehouse " + w.getCode());
    }

    private void apply(Warehouse w, WarehouseRequest req) {
        w.setCode(req.code().trim().toUpperCase());
        w.setName(req.name().trim());
        w.setLocation(req.location());
        w.setActive(req.active() == null || req.active());
    }

    // ----- stock movements -----
    @GetMapping("/stock/movements")
    public PageResponse<MovementView> movements(@RequestParam(required = false) Long productId,
                                                @RequestParam(required = false) Long warehouseId,
                                                @RequestParam(required = false) MovementType type,
                                                @RequestParam(defaultValue = "") String q,
                                                @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                                @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                                                @RequestParam(defaultValue = "0") int page,
                                                @RequestParam(defaultValue = "25") int size) {
        return PageResponse.of(movements.search(productId, warehouseId, type, q.trim().toLowerCase(),
                from == null ? LocalDate.of(2000, 1, 1) : from, to == null ? LocalDate.of(2999, 1, 1) : to,
                PageRequest.of(page, Math.min(size, 500), Sort.by(Sort.Direction.DESC, "movementDate", "id"))), MovementView::of);
    }

    @GetMapping("/stock/movements/export")
    public ResponseEntity<byte[]> exportMovements(@RequestParam(required = false) Long productId) {
        var rows = movements.search(productId, null, null, "", LocalDate.of(2000, 1, 1), LocalDate.of(2999, 1, 1),
                PageRequest.of(0, 10_000, Sort.by(Sort.Direction.DESC, "movementDate", "id"))).map(MovementView::of).getContent();
        return Csv.download("stock-movements.csv",
                List.of("Date", "SKU", "Product", "Warehouse", "Type", "Quantity", "Unit cost", "Reference", "Note", "By"), rows,
                m -> List.of(m.movementDate(), m.sku(), m.productName(), m.warehouseCode(), m.type(), m.quantity(), m.unitCost(),
                        m.referenceNo() == null ? "" : m.referenceNo(), m.note() == null ? "" : m.note(), m.createdBy()));
    }

    @PostMapping("/stock/adjust")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','WAREHOUSE')")
    @Transactional
    public void adjust(@Valid @RequestBody AdjustRequest req) {
        inventory.adjust(req.productId(), req.warehouseId(), req.countedQuantity(), req.reason());
    }

    @PostMapping("/stock/transfer")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','WAREHOUSE')")
    @Transactional
    public void transfer(@Valid @RequestBody TransferRequest req) {
        inventory.transfer(req.productId(), req.fromWarehouseId(), req.toWarehouseId(), req.quantity(), req.note());
    }
}
