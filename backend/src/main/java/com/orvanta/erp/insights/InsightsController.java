package com.orvanta.erp.insights;

import com.orvanta.erp.insights.InsightDtos.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.purchasing.PurchasingDtos.LineRequest;
import com.orvanta.erp.purchasing.PurchasingDtos.PurchaseOrderRequest;
import com.orvanta.erp.purchasing.PurchasingService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Insights")
@RestController
@RequestMapping("/api/insights")
public class InsightsController {
    private final ReorderService reorder;
    private final CashFlowService cashFlow;
    private final AnomalyService anomalies;
    private final PurchasingService purchasing;

    public InsightsController(ReorderService reorder, CashFlowService cashFlow, AnomalyService anomalies, PurchasingService purchasing) {
        this.reorder = reorder;
        this.purchasing = purchasing;
        this.cashFlow = cashFlow;
        this.anomalies = anomalies;
    }

    @Operation(summary = "Smart reorder points with lead time, safety stock and incoming purchase orders")
    @GetMapping("/reorder")
    public ReorderPlan reorder(@RequestParam(defaultValue = "false") boolean includeOk) {
        return reorder.plan(includeOk);
    }

    @Operation(summary = "Weekly cash-flow forecast")
    @GetMapping("/cash-flow")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','ACCOUNTANT')")
    public CashFlowForecast cashFlow(@RequestParam(defaultValue = "8") int weeks) {
        return cashFlow.forecast(Math.clamp(weeks, 1, 26));
    }

    @Operation(summary = "Anomaly detection on expenses and manual journal entries")
    @GetMapping("/anomalies")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','ACCOUNTANT')")
    public AnomalyReport anomalies(@RequestParam(defaultValue = "90") int days) {
        return anomalies.scan(Math.clamp(days, 7, 365));
    }

    public record CreatePosRequest(@NotNull Long warehouseId, @NotEmpty Set<Long> productIds) {
    }

    public record CreatedPo(Long id, String number, String supplierName, int lines) {
    }

    @Operation(summary = "Turn reorder suggestions into draft purchase orders, one per preferred supplier")
    @PostMapping("/reorder/purchase-orders")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','WAREHOUSE')")
    @Transactional
    public List<CreatedPo> createPurchaseOrders(@Valid @RequestBody CreatePosRequest req) {
        Map<Long, List<ReorderSuggestion>> bySupplier = reorder.plan(false).suggestions().stream()
                .filter(s -> req.productIds().contains(s.productId()) && s.suggestedQty() > 0)
                .peek(s -> {
                    if (s.supplierId() == null) {
                        throw new BusinessException("%s has no preferred supplier".formatted(s.sku()));
                    }
                })
                .collect(Collectors.groupingBy(ReorderSuggestion::supplierId));
        return bySupplier.entrySet().stream().map(e -> {
            var lines = e.getValue().stream().map(s -> new LineRequest(s.productId(), s.suggestedQty(), s.unitCost())).toList();
            var po = purchasing.create(new PurchaseOrderRequest(e.getKey(), req.warehouseId(), null, null,
                    "Generated from smart reorder suggestions", lines));
            return new CreatedPo(po.getId(), po.getNumber(), po.getSupplier().getName(), lines.size());
        }).toList();
    }
}
