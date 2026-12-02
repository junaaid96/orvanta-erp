package com.orvanta.erp.ai;

import com.orvanta.erp.ai.ReportSpec.Chart;
import com.orvanta.erp.ai.ReportSpec.Dataset;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Executes a {@link ReportSpec} using only whitelisted SQL fragments (no injection surface). */
@Component
public class ReportEngine {
    private final JdbcClient jdbc;

    public ReportEngine(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public record Row(String label, BigDecimal value, Long count) {
    }

    public record ReportResult(String title, ReportSpec spec, String valueLabel, List<Row> rows, BigDecimal total,
                               String interpretedBy, String note) {
    }

    private record Source(String from, String valueExpr, String valueLabel, String dateExpr, Map<String, String> dims, String defaultDim) {
    }

    private static final Map<Dataset, Source> SOURCES = Map.of(
            Dataset.RECEIVABLES, new Source("""
                    invoices i JOIN customers c ON c.id = i.customer_id
                    WHERE i.status IN ('ISSUED','PARTIALLY_PAID') AND (current_date - i.due_date) >= :minDays""",
                    "sum(i.total - i.amount_paid - i.amount_credited)", "Balance due", null,
                    Map.of("customer", "c.name", "region", "coalesce(c.region, 'Unassigned')",
                            "aging", """
                                    CASE WHEN current_date - i.due_date <= 0 THEN '0. Not yet due'
                                         WHEN current_date - i.due_date <= 30 THEN '1. 1-30 days'
                                         WHEN current_date - i.due_date <= 60 THEN '2. 31-60 days'
                                         WHEN current_date - i.due_date <= 90 THEN '3. 61-90 days'
                                         ELSE '4. 90+ days' END"""), "customer"),
            Dataset.SALES, new Source("""
                    sales_order_lines l JOIN sales_orders o ON o.id = l.order_id JOIN products p ON p.id = l.product_id
                    LEFT JOIN categories cat ON cat.id = p.category_id JOIN customers c ON c.id = o.customer_id
                    WHERE o.status IN ('DELIVERED','INVOICED') AND o.order_date >= current_date - :days""",
                    "sum(l.line_total)", "Revenue (incl. tax)", "o.order_date",
                    Map.of("product", "p.name", "category", "coalesce(cat.name, 'Uncategorised')", "customer", "c.name",
                            "month", "to_char(o.order_date, 'YYYY-MM')", "region", "coalesce(c.region, 'Unassigned')"), "product"),
            Dataset.EXPENSES, new Source("""
                    expenses e LEFT JOIN suppliers s ON s.id = e.supplier_id WHERE e.expense_date >= current_date - :days""",
                    "sum(e.amount)", "Amount spent", "e.expense_date",
                    Map.of("category", "e.category", "month", "to_char(e.expense_date, 'YYYY-MM')", "supplier", "coalesce(s.name, 'No supplier')"), "category"),
            Dataset.INVENTORY, new Source("""
                    stock_levels sl JOIN products p ON p.id = sl.product_id JOIN warehouses w ON w.id = sl.warehouse_id
                    LEFT JOIN categories cat ON cat.id = p.category_id WHERE sl.quantity <> 0""",
                    "sum(sl.quantity * p.cost_price)", "Stock value (cost)", null,
                    Map.of("product", "p.name", "category", "coalesce(cat.name, 'Uncategorised')", "warehouse", "w.name"), "category"),
            Dataset.PURCHASES, new Source("""
                    purchase_orders o JOIN suppliers s ON s.id = o.supplier_id
                    WHERE o.status <> 'CANCELLED' AND o.order_date >= current_date - :days""",
                    "sum(o.total)", "Purchase value", "o.order_date",
                    Map.of("supplier", "s.name", "month", "to_char(o.order_date, 'YYYY-MM')", "status", "o.status"), "supplier"));

    /** Fills in defaults and drops anything not on the whitelist. */
    public ReportSpec normalize(ReportSpec spec) {
        Dataset ds = spec.dataset() == null ? Dataset.SALES : spec.dataset();
        Source src = SOURCES.get(ds);
        String dim = spec.groupBy() == null ? null : spec.groupBy().toLowerCase().trim();
        if (dim == null || !src.dims().containsKey(dim)) {
            dim = src.defaultDim();
        }
        int days = spec.lastDays() == null || spec.lastDays() <= 0 ? 90 : Math.min(spec.lastDays(), 3650);
        int limit = spec.limit() == null || spec.limit() <= 0 ? 12 : Math.min(spec.limit(), 50);
        int minDays = spec.minDaysOverdue() == null ? 0 : Math.max(spec.minDaysOverdue(), -3650);
        Chart chart = spec.chart() == null ? ("month".equals(dim) ? Chart.LINE : Chart.BAR) : spec.chart();
        String title = spec.title() == null || spec.title().isBlank() ? defaultTitle(ds, dim, days, minDays) : spec.title();
        return new ReportSpec(ds, dim, ds == Dataset.RECEIVABLES ? minDays : null, ds == Dataset.RECEIVABLES || ds == Dataset.INVENTORY ? null : days,
                limit, chart, title);
    }

    private static String defaultTitle(Dataset ds, String dim, int days, int minDays) {
        return switch (ds) {
            case RECEIVABLES -> (minDays > 0 ? "Invoices overdue more than %d days".formatted(minDays) : "Unpaid invoices") + " by " + dim;
            case SALES -> "Sales by %s (last %d days)".formatted(dim, days);
            case EXPENSES -> "Expenses by %s (last %d days)".formatted(dim, days);
            case INVENTORY -> "Inventory value by " + dim;
            case PURCHASES -> "Purchases by %s (last %d days)".formatted(dim, days);
        };
    }

    @Transactional(readOnly = true)
    public ReportResult run(ReportSpec raw, String interpretedBy) {
        ReportSpec spec = normalize(raw);
        Source src = SOURCES.get(spec.dataset());
        String dimExpr = src.dims().get(spec.groupBy());
        String order = "month".equals(spec.groupBy()) || "aging".equals(spec.groupBy()) ? "1 ASC" : "2 DESC";
        String sql = "SELECT " + dimExpr + " AS label, coalesce(" + src.valueExpr() + ", 0) AS value, count(*) AS cnt FROM "
                + src.from() + " GROUP BY 1 ORDER BY " + order + " LIMIT :limit";
        var stmt = jdbc.sql(sql).param("limit", spec.limit());
        if (sql.contains(":minDays")) {
            stmt = stmt.param("minDays", spec.minDaysOverdue() == null ? 0 : spec.minDaysOverdue());
        }
        if (sql.contains(":days")) {
            stmt = stmt.param("days", spec.lastDays());
        }
        List<Row> rows = stmt.query((rs, n) -> new Row(rs.getString(1), rs.getBigDecimal(2), rs.getLong(3))).list();
        BigDecimal total = rows.stream().map(Row::value).reduce(BigDecimal.ZERO, BigDecimal::add);
        return new ReportResult(spec.title(), spec, src.valueLabel(), rows, total, interpretedBy,
                rows.isEmpty() ? "No data matched this question." : null);
    }
}
