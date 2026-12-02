package com.orvanta.erp.insights;

import com.orvanta.erp.common.Money;
import com.orvanta.erp.insights.InsightDtos.*;
import java.math.BigDecimal;
import java.util.Comparator;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Smart reorder points: demand velocity from real shipments, supplier lead time, safety stock and incoming POs.
 * reorderPoint = avgDailyDemand × leadTime + safetyStock, safetyStock = avgDailyDemand × leadTime × 0.5.
 */
@Service
@Transactional(readOnly = true)
public class ReorderService {
    static final int LOOKBACK_DAYS = 90;
    static final int COVERAGE_DAYS = 30;
    private final JdbcClient jdbc;

    public ReorderService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    private record Row(Long id, String sku, String name, String unit, Long supplierId, String supplierName, int leadTime,
                       int reorderLevel, int reorderQty, BigDecimal cost, int onHand, int incoming, int sold) {
    }

    public ReorderPlan plan(boolean includeOk) {
        List<Row> rows = jdbc.sql("""
                SELECT p.id, p.sku, p.name, p.unit, s.id AS sid, s.name AS sname, coalesce(s.lead_time_days, 7) AS lead,
                       p.reorder_level, p.reorder_qty, p.cost_price,
                       coalesce((SELECT sum(quantity) FROM stock_levels sl WHERE sl.product_id = p.id), 0) AS on_hand,
                       coalesce((SELECT sum(l.quantity - l.received_qty) FROM purchase_order_lines l JOIN purchase_orders o ON o.id = l.order_id
                                 WHERE l.product_id = p.id AND o.status IN ('APPROVED','PARTIALLY_RECEIVED','PENDING_APPROVAL')), 0) AS incoming,
                       coalesce((SELECT -sum(m.quantity) FROM stock_movements m WHERE m.product_id = p.id AND m.type = 'SHIPMENT'
                                 AND m.movement_date >= current_date - :days), 0) AS sold
                FROM products p LEFT JOIN suppliers s ON s.id = p.preferred_supplier_id
                WHERE p.active ORDER BY p.sku
                """).param("days", LOOKBACK_DAYS)
                .query((rs, n) -> new Row(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4),
                        (Long) rs.getObject(5), rs.getString(6), rs.getInt(7), rs.getInt(8), rs.getInt(9), rs.getBigDecimal(10),
                        rs.getInt(11), rs.getInt(12), rs.getInt(13))).list();
        List<ReorderSuggestion> suggestions = rows.stream().map(this::suggest)
                .filter(s -> includeOk || s.urgency() != Urgency.OK)
                .sorted(Comparator.comparing(ReorderSuggestion::urgency).thenComparing(s -> s.daysOfCover() == null ? Double.MAX_VALUE : s.daysOfCover()))
                .toList();
        BigDecimal total = suggestions.stream().map(ReorderSuggestion::estimatedCost).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new ReorderPlan(suggestions, total, LOOKBACK_DAYS);
    }

    private ReorderSuggestion suggest(Row r) {
        double daily = r.sold() / (double) LOOKBACK_DAYS;
        int safety = (int) Math.ceil(daily * r.leadTime() * 0.5);
        int rop = Math.max((int) Math.ceil(daily * r.leadTime()) + safety, r.reorderLevel());
        int position = r.onHand() + r.incoming();
        Double cover = daily > 0 ? Math.round(r.onHand() / daily * 10) / 10.0 : null;
        int qty = 0;
        Urgency urgency = Urgency.OK;
        String rationale;
        if (position <= rop) {
            int target = (int) Math.ceil(daily * (r.leadTime() + COVERAGE_DAYS)) + safety;
            qty = Math.max(r.reorderQty(), target - position);
            if (r.onHand() <= 0 || (cover != null && cover < r.leadTime())) {
                urgency = Urgency.CRITICAL;
            } else if (cover != null && cover < r.leadTime() * 1.5) {
                urgency = Urgency.HIGH;
            } else {
                urgency = Urgency.MEDIUM;
            }
            rationale = "Stock position %d (on hand %d + incoming %d) is at or below the reorder point %d. Demand ≈ %.1f/day, lead time %d days%s."
                    .formatted(position, r.onHand(), r.incoming(), rop, daily, r.leadTime(),
                            cover == null ? "" : ", ≈ %.1f days of cover left".formatted(cover));
        } else {
            rationale = "Healthy: stock position %d is above the reorder point %d.".formatted(position, rop);
        }
        return new ReorderSuggestion(r.id(), r.sku(), r.name(), r.unit(), r.supplierId(), r.supplierName(), r.onHand(), r.incoming(),
                Math.round(daily * 100) / 100.0, r.leadTime(), safety, rop, cover, qty, r.cost(),
                Money.round(r.cost().multiply(BigDecimal.valueOf(qty))), urgency, rationale);
    }
}
