package com.orvanta.erp.insights;

import com.orvanta.erp.common.Money;
import com.orvanta.erp.insights.InsightDtos.*;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Rolling weekly cash-flow forecast built from what the ledger already knows: open invoices by due date (adjusted by the
 * historical on-time collection rate), supplier payables by payment terms and the run-rate of operating expenses.
 */
@Service
@Transactional(readOnly = true)
public class CashFlowService {
    private final JdbcClient jdbc;

    public CashFlowService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    private record Due(LocalDate date, BigDecimal amount) {
    }

    public CashFlowForecast forecast(int weeks) {
        LocalDate today = LocalDate.now();
        LocalDate weekStart = today.with(DayOfWeek.MONDAY);
        BigDecimal cash = jdbc.sql("""
                SELECT coalesce(sum(l.debit - l.credit), 0) FROM journal_lines l JOIN accounts a ON a.id = l.account_id
                WHERE a.code IN ('1000', '1010')""").query(BigDecimal.class).single();
        List<Due> receivables = jdbc.sql("""
                SELECT due_date, total - amount_paid - amount_credited FROM invoices
                WHERE status IN ('ISSUED','PARTIALLY_PAID')""")
                .query((rs, n) -> new Due(rs.getDate(1).toLocalDate(), rs.getBigDecimal(2))).list();
        List<Due> payables = jdbc.sql("""
                SELECT coalesce((SELECT max(r.receipt_date) FROM goods_receipts r WHERE r.purchase_order_id = o.id), o.order_date)
                       + s.payment_terms_days, o.received_value - o.amount_paid
                FROM purchase_orders o JOIN suppliers s ON s.id = o.supplier_id WHERE o.received_value > o.amount_paid""")
                .query((rs, n) -> new Due(rs.getDate(1).toLocalDate(), rs.getBigDecimal(2))).list();
        BigDecimal opex90 = jdbc.sql("""
                SELECT coalesce(sum(l.debit - l.credit), 0) FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id
                JOIN accounts a ON a.id = l.account_id WHERE a.code LIKE '6%' AND e.entry_date >= :from""")
                .param("from", today.minusDays(90)).query(BigDecimal.class).single();
        BigDecimal weeklyOpex = opex90.multiply(BigDecimal.valueOf(7)).divide(BigDecimal.valueOf(90), 2, RoundingMode.HALF_UP);
        BigDecimal collectionRate = collectionRate();

        List<CashFlowWeek> result = new ArrayList<>();
        BigDecimal opening = Money.round(cash);
        BigDecimal lowest = opening;
        LocalDate lowestWeek = weekStart;
        for (int w = 0; w < weeks; w++) {
            LocalDate start = weekStart.plusWeeks(w);
            LocalDate end = start.plusDays(6);
            boolean first = w == 0;
            BigDecimal inflow = Money.round(sumDue(receivables, start, end, first).multiply(collectionRate));
            BigDecimal supplier = Money.round(sumDue(payables, start, end, first));
            BigDecimal closing = opening.add(inflow).subtract(supplier).subtract(weeklyOpex);
            result.add(new CashFlowWeek(w + 1, start, end, opening, inflow, supplier, weeklyOpex, closing));
            if (closing.compareTo(lowest) < 0) {
                lowest = closing;
                lowestWeek = start;
            }
            opening = closing;
        }
        List<String> assumptions = List.of(
                "Open invoices are collected on their due date; overdue balances are expected in week 1.",
                "Expected collections are scaled by the historical collection rate (%s%%).".formatted(collectionRate.multiply(BigDecimal.valueOf(100)).setScale(0, RoundingMode.HALF_UP)),
                "Supplier bills are paid on receipt date + supplier payment terms.",
                "Operating expenses continue at the last 90 days' run-rate (%s per week).".formatted(weeklyOpex));
        return new CashFlowForecast(Money.round(cash), weeklyOpex, collectionRate, result, lowest, lowestWeek, lowest.signum() < 0, assumptions);
    }

    private static BigDecimal sumDue(List<Due> dues, LocalDate start, LocalDate end, boolean includeOverdue) {
        return dues.stream().filter(d -> (includeOverdue && d.date().isBefore(start)) || (!d.date().isBefore(start) && !d.date().isAfter(end)))
                .map(Due::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    /** Share of invoice value from the last year that was collected (paid or credited). */
    private BigDecimal collectionRate() {
        BigDecimal[] v = jdbc.sql("""
                SELECT coalesce(sum(total), 0), coalesce(sum(amount_paid + amount_credited), 0) FROM invoices
                WHERE issue_date >= current_date - 365 AND due_date < current_date""")
                .query((rs, n) -> new BigDecimal[]{rs.getBigDecimal(1), rs.getBigDecimal(2)}).single();
        if (v[0].signum() == 0) {
            return BigDecimal.ONE;
        }
        BigDecimal rate = v[1].divide(v[0], 2, RoundingMode.HALF_UP);
        return rate.max(new BigDecimal("0.50")).min(BigDecimal.ONE);
    }
}
