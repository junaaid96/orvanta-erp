package com.orvanta.erp.inventory;

import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.common.Csv;
import com.orvanta.erp.common.Money;
import com.orvanta.erp.common.NotFoundException;
import com.orvanta.erp.common.PageResponse;
import com.orvanta.erp.inventory.InventoryDtos.*;
import com.orvanta.erp.partners.SupplierRepository;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Products")
@RestController
@RequestMapping("/api/products")
@Transactional(readOnly = true)
public class ProductController {
    private final ProductRepository products;
    private final CategoryRepository categories;
    private final SupplierRepository suppliers;
    private final StockLevelRepository levels;
    private final AuditService audit;
    private final JdbcClient jdbc;

    public ProductController(ProductRepository products, CategoryRepository categories, SupplierRepository suppliers,
                             StockLevelRepository levels, AuditService audit, JdbcClient jdbc) {
        this.products = products;
        this.categories = categories;
        this.suppliers = suppliers;
        this.levels = levels;
        this.audit = audit;
        this.jdbc = jdbc;
    }

    @GetMapping
    public PageResponse<ProductView> search(@RequestParam(defaultValue = "") String q,
                                            @RequestParam(required = false) Long categoryId,
                                            @RequestParam(defaultValue = "false") boolean activeOnly,
                                            @RequestParam(defaultValue = "false") boolean lowStock,
                                            @RequestParam(defaultValue = "0") int page,
                                            @RequestParam(defaultValue = "20") int size,
                                            @RequestParam(defaultValue = "name") String sort,
                                            @RequestParam(defaultValue = "asc") String dir) {
        var result = products.search(q.trim().toLowerCase(), categoryId, activeOnly, lowStock,
                PageRequest.of(page, Math.min(size, 500), Sort.by(Sort.Direction.fromString(dir), sort)));
        Map<Long, Integer> onHand = onHandMap();
        return PageResponse.of(result, p -> toView(p, onHand.getOrDefault(p.getId(), 0)));
    }

    @GetMapping("/{id}")
    public ProductDetail get(@PathVariable Long id) {
        Product p = products.findById(id).orElseThrow(() -> new NotFoundException("Product", id));
        List<StockByWarehouse> stock = levels.findByProduct(id).stream()
                .map(s -> new StockByWarehouse(s.getWarehouse().getId(), s.getWarehouse().getCode(), s.getWarehouse().getName(), s.getQuantity()))
                .toList();
        return new ProductDetail(toView(p, levels.totalFor(id)), stock);
    }

    /** Barcode / QR / SKU scanner lookup. */
    @GetMapping("/lookup")
    public ProductView lookup(@RequestParam String code) {
        Product p = products.findByBarcode(code.trim())
                .or(() -> products.findBySkuIgnoreCase(code.trim()))
                .orElseThrow(() -> new NotFoundException("Product with code", code));
        return toView(p, levels.totalFor(p.getId()));
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> export() {
        Map<Long, Integer> onHand = onHandMap();
        List<ProductView> rows = products.findAll(Sort.by("sku")).stream().map(p -> toView(p, onHand.getOrDefault(p.getId(), 0))).toList();
        return Csv.download("products.csv",
                List.of("SKU", "Barcode", "Name", "Category", "Unit", "Cost", "Price", "Tax %", "On hand", "Stock value", "Reorder level", "Status", "Active"),
                rows, v -> List.of(v.sku(), v.barcode() == null ? "" : v.barcode(), v.name(), v.categoryName() == null ? "" : v.categoryName(),
                        v.unit(), v.costPrice(), v.salePrice(), v.taxRate(), v.onHand(), v.stockValue(), v.reorderLevel(), v.stockStatus(), v.active()));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','WAREHOUSE')")
    @Transactional
    public ProductView create(@Valid @RequestBody ProductRequest req) {
        if (products.existsBySkuIgnoreCase(req.sku())) {
            throw new BusinessException("SKU '%s' already exists".formatted(req.sku()));
        }
        Product p = new Product();
        apply(p, req);
        products.save(p);
        audit.record("CREATED", "Product", p.getId(), "Created product %s %s".formatted(p.getSku(), p.getName()));
        return toView(p, 0);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','WAREHOUSE')")
    @Transactional
    public ProductView update(@PathVariable Long id, @Valid @RequestBody ProductRequest req) {
        Product p = products.findById(id).orElseThrow(() -> new NotFoundException("Product", id));
        BigDecimal oldPrice = p.getSalePrice();
        apply(p, req);
        String priceNote = oldPrice.compareTo(p.getSalePrice()) != 0 ? " (price %s → %s)".formatted(oldPrice, p.getSalePrice()) : "";
        audit.record("UPDATED", "Product", p.getId(), "Updated product %s%s".formatted(p.getSku(), priceNote));
        return toView(p, levels.totalFor(id));
    }

    private void apply(Product p, ProductRequest req) {
        p.setSku(req.sku().trim().toUpperCase());
        p.setBarcode(req.barcode() == null || req.barcode().isBlank() ? null : req.barcode().trim());
        p.setName(req.name().trim());
        p.setDescription(req.description());
        p.setCategory(req.categoryId() == null ? null : categories.findById(req.categoryId()).orElseThrow(() -> new NotFoundException("Category", req.categoryId())));
        p.setPreferredSupplier(req.preferredSupplierId() == null ? null : suppliers.findById(req.preferredSupplierId()).orElseThrow(() -> new NotFoundException("Supplier", req.preferredSupplierId())));
        p.setUnit(req.unit());
        if (p.getId() == null) {
            p.setCostPrice(req.costPrice());
        }
        p.setSalePrice(req.salePrice());
        p.setTaxRate(req.taxRate());
        p.setReorderLevel(req.reorderLevel());
        p.setReorderQty(req.reorderQty());
        p.setActive(req.active() == null || req.active());
    }

    private Map<Long, Integer> onHandMap() {
        return jdbc.sql("SELECT product_id, sum(quantity) FROM stock_levels GROUP BY product_id")
                .query((rs, n) -> Map.entry(rs.getLong(1), rs.getInt(2))).list().stream()
                .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
    }

    static ProductView toView(Product p, int onHand) {
        StockStatus status = onHand <= 0 ? StockStatus.OUT : onHand <= p.getReorderLevel() ? StockStatus.LOW : StockStatus.IN_STOCK;
        BigDecimal margin = p.getSalePrice().signum() == 0 ? BigDecimal.ZERO
                : p.getSalePrice().subtract(p.getCostPrice()).multiply(Money.HUNDRED).divide(p.getSalePrice(), 1, RoundingMode.HALF_UP);
        return new ProductView(p.getId(), p.getSku(), p.getBarcode(), p.getName(), p.getDescription(),
                p.getCategory() == null ? null : p.getCategory().getId(), p.getCategory() == null ? null : p.getCategory().getName(),
                p.getPreferredSupplier() == null ? null : p.getPreferredSupplier().getId(),
                p.getPreferredSupplier() == null ? null : p.getPreferredSupplier().getName(),
                p.getUnit(), p.getCostPrice(), p.getSalePrice(), p.getTaxRate(), p.getReorderLevel(), p.getReorderQty(), p.isActive(),
                onHand, Money.round(p.getCostPrice().multiply(BigDecimal.valueOf(onHand))), status, margin, p.getUpdatedAt(), p.getVersion());
    }
}
