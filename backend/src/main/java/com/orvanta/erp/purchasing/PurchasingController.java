package com.orvanta.erp.purchasing;

import com.orvanta.erp.common.Csv;
import com.orvanta.erp.common.PageResponse;
import com.orvanta.erp.purchasing.PurchasingDtos.*;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Purchasing")
@RestController
@RequestMapping("/api/purchase-orders")
public class PurchasingController {
    private static final LocalDate MIN = LocalDate.of(2000, 1, 1);
    private static final LocalDate MAX = LocalDate.of(2999, 12, 31);
    private final PurchasingService purchasing;
    private final PurchaseOrderRepository orders;

    public PurchasingController(PurchasingService purchasing, PurchaseOrderRepository orders) {
        this.purchasing = purchasing;
        this.orders = orders;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public PageResponse<PurchaseOrderSummary> list(@RequestParam(defaultValue = "") String q,
                                                   @RequestParam(required = false) PurchaseOrderStatus status,
                                                   @RequestParam(required = false) Long supplierId,
                                                   @RequestParam(defaultValue = "0") int page,
                                                   @RequestParam(defaultValue = "20") int size) {
        return PageResponse.of(orders.search(q.trim().toLowerCase(), status, supplierId, MIN, MAX,
                PageRequest.of(page, Math.min(size, 500), Sort.by(Sort.Direction.DESC, "orderDate", "id"))), PurchasingService::summary);
    }

    @GetMapping("/settings")
    public Map<String, BigDecimal> settings() {
        return Map.of("approvalThreshold", purchasing.approvalThreshold());
    }

    @GetMapping("/export")
    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> export() {
        List<PurchaseOrderSummary> rows = orders.search("", null, null, MIN, MAX, PageRequest.of(0, 20_000, Sort.by(Sort.Direction.DESC, "orderDate")))
                .map(PurchasingService::summary).getContent();
        return Csv.download("purchase-orders.csv", List.of("Number", "Date", "Supplier", "Warehouse", "Status", "Total", "Received", "Paid", "Payable"),
                rows, o -> List.of(o.number(), o.orderDate(), o.supplierName(), o.warehouseCode(), o.status(), o.total(), o.receivedValue(),
                        o.amountPaid(), o.payable()));
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public PurchaseOrderView get(@PathVariable Long id) {
        return purchasing.view(purchasing.find(id));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','WAREHOUSE')")
    @Transactional
    public PurchaseOrderView create(@Valid @RequestBody PurchaseOrderRequest req) {
        return purchasing.view(purchasing.create(req));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','WAREHOUSE')")
    @Transactional
    public PurchaseOrderView update(@PathVariable Long id, @Valid @RequestBody PurchaseOrderRequest req) {
        return purchasing.view(purchasing.update(id, req));
    }

    @PostMapping("/{id}/submit")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','WAREHOUSE')")
    @Transactional
    public PurchaseOrderView submit(@PathVariable Long id) {
        return purchasing.view(purchasing.submit(id));
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    @Transactional
    public PurchaseOrderView approve(@PathVariable Long id) {
        return purchasing.view(purchasing.approve(id));
    }

    @PostMapping("/{id}/reject")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    @Transactional
    public PurchaseOrderView reject(@PathVariable Long id, @RequestBody(required = false) Map<String, String> body) {
        return purchasing.view(purchasing.reject(id, body == null ? null : body.get("reason")));
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    @Transactional
    public PurchaseOrderView cancel(@PathVariable Long id) {
        return purchasing.view(purchasing.cancel(id));
    }

    @PostMapping("/{id}/receive")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','WAREHOUSE')")
    @Transactional
    public PurchaseOrderView receive(@PathVariable Long id, @Valid @RequestBody ReceiveRequest req) {
        purchasing.receive(id, req);
        return purchasing.view(purchasing.find(id));
    }

    @PostMapping("/{id}/payments")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','ACCOUNTANT')")
    @Transactional
    public PurchaseOrderView pay(@PathVariable Long id, @Valid @RequestBody SupplierPaymentRequest req) {
        purchasing.pay(id, req);
        return purchasing.view(purchasing.find(id));
    }
}
