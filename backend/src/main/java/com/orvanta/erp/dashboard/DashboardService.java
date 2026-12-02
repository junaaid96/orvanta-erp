package com.orvanta.erp.dashboard;

import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.Money;
import com.orvanta.erp.dashboard.DashboardDtos.*;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Read-model queries for the executive dashboard. Uses aggregate SQL to avoid loading entities (no N+1). */
@Service
@Transactional(readOnly = true)
public class DashboardService {
    private final JdbcClient jdbc;
    private final AuditService audit;

    public DashboardService(JdbcClient jdbc, AuditService audit) {
        this.jdbc = jdbc;
        this.audit = audit;
    }

    /** Net movement (credit - debit) for accounts whose code starts with one of the prefixes. */
    BigDecimal creditNet(String codePattern, LocalDate from, LocalDate to) {
        return jdbc.sql("""
                SELECT coalesce(sum(l.credit - l.debit), 0) FROM journal_lines l
                JOIN journal_entries e ON e.id = l.entry_id JOIN accounts a ON a.id = l.account_id
                WHERE a.code SIMILAR TO :p AND e.entry_date BETWEEN :from AND :to
                """).param("p", codePattern).param("from", from).param("to", to).query(BigDecimal.class).single();
    }

    BigDecimal debitBalance(String codePattern) {
        return jdbc.sql("""
                SELECT coalesce(sum(l.debit - l.credit), 0) FROM journal_lines l JOIN accounts a ON a.id = l.account_id
                WHERE a.code SIMILAR TO :p
                """).param("p", codePattern).query(BigDecimal.class).single();
    }

    private long count(String sql) {
        return jdbc.sql(sql).query(Long.class).single();
    }

    private BigDecimal amount(String sql) {
        var spec = jdbc.sql(sql);
        if (sql.contains(":today")) {
            spec = spec.param("today", LocalDate.now());
        }
        return spec.query(BigDecimal.class).single();
    }

    public Kpis kpis() {
        LocalDate today = LocalDate.now();
        LocalDate monthStart = today.withDayOfMonth(1);
        LocalDate prevStart = monthStart.minusMonths(1);
        BigDecimal revenueMtd = creditNet("4%", monthStart, today);
        BigDecimal revenuePrev = creditNet("4%", prevStart, monthStart.minusDays(1));
        BigDecimal revenueYtd = creditNet("4%", today.withDayOfYear(1), today);
        BigDecimal cogsMtd = creditNet("5%", monthStart, today).negate();
        BigDecimal opexMtd = creditNet("6%", monthStart, today).negate();
        BigDecimal gross = revenueMtd.subtract(cogsMtd);
        BigDecimal margin = revenueMtd.signum() == 0 ? BigDecimal.ZERO : gross.multiply(Money.HUNDRED).divide(revenueMtd, 1, RoundingMode.HALF_UP);
        return new Kpis(revenueMtd, revenuePrev, revenueYtd, gross, margin, opexMtd, gross.subtract(opexMtd),
                debitBalance("10(00|10)"),
                amount("SELECT coalesce(sum(total - amount_paid - amount_credited), 0) FROM invoices WHERE status IN ('ISSUED','PARTIALLY_PAID')"),
                amount("SELECT coalesce(sum(total - amount_paid - amount_credited), 0) FROM invoices WHERE status IN ('ISSUED','PARTIALLY_PAID') AND due_date < :today"),
                amount("SELECT coalesce(sum(received_value - amount_paid), 0) FROM purchase_orders"),
                amount("SELECT coalesce(sum(s.quantity * p.cost_price), 0) FROM stock_levels s JOIN products p ON p.id = s.product_id"),
                count("""
                        SELECT count(*) FROM products p WHERE p.active AND
                        (SELECT coalesce(sum(quantity), 0) FROM stock_levels s WHERE s.product_id = p.id) <= p.reorder_level"""),
                count("SELECT count(*) FROM sales_orders WHERE status IN ('DRAFT','CONFIRMED','DELIVERED')"),
                count("SELECT count(*) FROM purchase_orders WHERE status IN ('APPROVED','PARTIALLY_RECEIVED','PENDING_APPROVAL','DRAFT')"),
                count("SELECT count(*) FROM purchase_orders WHERE status = 'PENDING_APPROVAL'"),
                jdbc.sql("SELECT count(*) FROM invoices WHERE status IN ('ISSUED','PARTIALLY_PAID') AND due_date < :today")
                        .param("today", today).query(Long.class).single());
    }

    public List<MonthPoint> monthly(int months) {
        YearMonth current = YearMonth.now();
        LocalDate from = current.minusMonths(months - 1L).atDay(1);
        Map<String, BigDecimal[]> byMonth = new java.util.LinkedHashMap<>();
        jdbc.sql("""
                SELECT to_char(e.entry_date, 'YYYY-MM') AS m,
                       coalesce(sum(l.credit - l.debit) FILTER (WHERE a.type = 'REVENUE'), 0) AS revenue,
                       coalesce(sum(l.debit - l.credit) FILTER (WHERE a.type = 'EXPENSE'), 0) AS expenses
                FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id JOIN accounts a ON a.id = l.account_id
                WHERE e.entry_date >= :from GROUP BY m
                """).param("from", from)
                .query(rs -> {
                    byMonth.put(rs.getString(1), new BigDecimal[]{rs.getBigDecimal(2), rs.getBigDecimal(3)});
                });
        List<MonthPoint> points = new ArrayList<>();
        DateTimeFormatter key = DateTimeFormatter.ofPattern("yyyy-MM");
        DateTimeFormatter label = DateTimeFormatter.ofPattern("MMM yy");
        for (int i = months - 1; i >= 0; i--) {
            YearMonth ym = current.minusMonths(i);
            BigDecimal[] v = byMonth.getOrDefault(ym.format(key), new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});
            points.add(new MonthPoint(ym.format(label), v[0], v[1], v[0].subtract(v[1])));
        }
        return points;
    }

    private List<NamedValue> named(String sql, LocalDate from, int limit) {
        return jdbc.sql(sql).param("from", from).param("limit", limit)
                .query((rs, n) -> new NamedValue(rs.getString(1), rs.getBigDecimal(2))).list();
    }

    public Dashboard dashboard() {
        LocalDate since = LocalDate.now().minusDays(90);
        List<NamedValue> byCategory = named("""
                SELECT coalesce(c.name, 'Uncategorised'), sum(l.line_total) FROM sales_order_lines l
                JOIN sales_orders o ON o.id = l.order_id JOIN products p ON p.id = l.product_id
                LEFT JOIN categories c ON c.id = p.category_id
                WHERE o.status IN ('DELIVERED','INVOICED') AND o.order_date >= :from
                GROUP BY 1 ORDER BY 2 DESC LIMIT :limit""", since, 8);
        List<NamedValue> topProducts = named("""
                SELECT p.name, sum(l.line_total) FROM sales_order_lines l
                JOIN sales_orders o ON o.id = l.order_id JOIN products p ON p.id = l.product_id
                WHERE o.status IN ('DELIVERED','INVOICED') AND o.order_date >= :from
                GROUP BY p.name ORDER BY 2 DESC LIMIT :limit""", since, 6);
        List<NamedValue> topCustomers = named("""
                SELECT c.name, sum(i.total) FROM invoices i JOIN customers c ON c.id = i.customer_id
                WHERE i.issue_date >= :from GROUP BY c.name ORDER BY 2 DESC LIMIT :limit""", LocalDate.now().minusDays(365), 6);
        List<StatusCount> status = jdbc.sql("SELECT status, count(*) FROM sales_orders GROUP BY status ORDER BY 2 DESC")
                .query((rs, n) -> new StatusCount(rs.getString(1), rs.getLong(2))).list();
        return new Dashboard(kpis(), monthly(12), byCategory, topProducts, topCustomers, status,
                audit.search("", "", 0, 8).content());
    }

    /** Compact map for the AI assistant. */
    public Map<String, Object> snapshot() {
        Kpis k = kpis();
        return Map.ofEntries(
                Map.entry("revenueThisMonth", k.revenueMtd()), Map.entry("revenueLastMonth", k.revenuePrevMonth()),
                Map.entry("revenueYearToDate", k.revenueYtd()), Map.entry("grossProfitThisMonth", k.grossProfitMtd()),
                Map.entry("grossMarginPct", k.grossMarginPct()), Map.entry("operatingExpensesThisMonth", k.expensesMtd()),
                Map.entry("netProfitThisMonth", k.netProfitMtd()), Map.entry("cashAndBank", k.cashBalance()),
                Map.entry("accountsReceivable", k.receivables()), Map.entry("overdueReceivables", k.overdueReceivables()),
                Map.entry("accountsPayable", k.payables()), Map.entry("inventoryValue", k.inventoryValue()),
                Map.entry("lowStockProducts", k.lowStockCount()), Map.entry("openSalesOrders", k.openSalesOrders()),
                Map.entry("openPurchaseOrders", k.openPurchaseOrders()), Map.entry("pendingApprovals", k.pendingApprovals()));
    }

}
