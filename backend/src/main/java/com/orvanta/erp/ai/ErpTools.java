package com.orvanta.erp.ai;

import com.orvanta.erp.dashboard.DashboardService;
import com.orvanta.erp.insights.CashFlowService;
import com.orvanta.erp.insights.InsightDtos.CashFlowWeek;
import com.orvanta.erp.insights.InsightDtos.ReorderSuggestion;
import com.orvanta.erp.insights.ReorderService;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Read-only tools the LLM can call (Spring AI tool calling). They query live ERP data so answers are grounded,
 * and they never modify anything.
 */
@Component
@Transactional(readOnly = true)
public class ErpTools {
    private final JdbcClient jdbc;
    private final DashboardService dashboard;
    private final ReorderService reorder;
    private final CashFlowService cashFlow;

    public ErpTools(JdbcClient jdbc, DashboardService dashboard, ReorderService reorder, CashFlowService cashFlow) {
        this.jdbc = jdbc;
        this.dashboard = dashboard;
        this.reorder = reorder;
        this.cashFlow = cashFlow;
    }

    public record ProductStock(String sku, String name, String category, int onHand, int reorderLevel, BigDecimal salePrice, BigDecimal costPrice) {
    }

    public record NamedAmount(String name, BigDecimal amount) {
    }

    public record OpenInvoice(String number, String customer, BigDecimal balance, String dueDate, int daysOverdue) {
    }

    public record OpenPo(String number, String supplier, String status, BigDecimal total, String expectedDate) {
    }

    @Tool(description = "Key business figures right now: revenue (this month, last month, year to date), gross profit, margin, expenses, net profit, cash, receivables, payables, inventory value, counts of low-stock items, open orders and pending approvals.")
    public Map<String, Object> getBusinessSnapshot() {
        return dashboard.snapshot();
    }

    @Tool(description = "Search products by name, SKU or category and return their stock on hand, reorder level and prices.")
    public List<ProductStock> searchProducts(@ToolParam(description = "Words to search for, e.g. 'printer' or 'SKU-1001'") String query) {
        String q = "%" + query.toLowerCase().trim() + "%";
        return jdbc.sql("""
                SELECT p.sku, p.name, coalesce(c.name, ''), coalesce((SELECT sum(quantity) FROM stock_levels s WHERE s.product_id = p.id), 0),
                       p.reorder_level, p.sale_price, p.cost_price
                FROM products p LEFT JOIN categories c ON c.id = p.category_id
                WHERE lower(p.name) LIKE :q OR lower(p.sku) LIKE :q OR lower(coalesce(c.name, '')) LIKE :q
                ORDER BY p.name LIMIT 15""").param("q", q)
                .query((rs, n) -> new ProductStock(rs.getString(1), rs.getString(2), rs.getString(3), rs.getInt(4), rs.getInt(5),
                        rs.getBigDecimal(6), rs.getBigDecimal(7))).list();
    }

    @Tool(description = "Products whose stock is at or below the reorder level, with smart reorder suggestions (quantity, urgency, supplier).")
    public List<ReorderSuggestion> getReorderSuggestions() {
        return reorder.plan(false).suggestions().stream().limit(15).toList();
    }

    @Tool(description = "Sales revenue grouped by product over the last N days (delivered and invoiced orders).")
    public List<NamedAmount> topProducts(@ToolParam(description = "Number of days to look back, e.g. 30") int days) {
        return jdbc.sql("""
                SELECT p.name, sum(l.line_total) FROM sales_order_lines l JOIN sales_orders o ON o.id = l.order_id
                JOIN products p ON p.id = l.product_id WHERE o.status IN ('DELIVERED','INVOICED') AND o.order_date >= current_date - :d
                GROUP BY p.name ORDER BY 2 DESC LIMIT 10""").param("d", Math.max(days, 1))
                .query((rs, n) -> new NamedAmount(rs.getString(1), rs.getBigDecimal(2))).list();
    }

    @Tool(description = "Customers ranked by invoiced sales over the last N days.")
    public List<NamedAmount> topCustomers(@ToolParam(description = "Number of days to look back, e.g. 90") int days) {
        return jdbc.sql("""
                SELECT c.name, sum(i.total) FROM invoices i JOIN customers c ON c.id = i.customer_id
                WHERE i.issue_date >= current_date - :d GROUP BY c.name ORDER BY 2 DESC LIMIT 10""").param("d", Math.max(days, 1))
                .query((rs, n) -> new NamedAmount(rs.getString(1), rs.getBigDecimal(2))).list();
    }

    @Tool(description = "Unpaid invoices that are past their due date, most overdue first.")
    public List<OpenInvoice> overdueInvoices() {
        return jdbc.sql("""
                SELECT i.number, c.name, i.total - i.amount_paid - i.amount_credited, i.due_date, current_date - i.due_date
                FROM invoices i JOIN customers c ON c.id = i.customer_id
                WHERE i.status IN ('ISSUED','PARTIALLY_PAID') AND i.due_date < current_date ORDER BY i.due_date LIMIT 20""")
                .query((rs, n) -> new OpenInvoice(rs.getString(1), rs.getString(2), rs.getBigDecimal(3), rs.getString(4), rs.getInt(5))).list();
    }

    @Tool(description = "Outstanding balance owed by a customer, looked up by (part of) the customer's name.")
    public List<NamedAmount> customerBalance(@ToolParam(description = "Customer name or part of it") String name) {
        return jdbc.sql("""
                SELECT c.name, coalesce(sum(i.total - i.amount_paid - i.amount_credited), 0) FROM customers c
                LEFT JOIN invoices i ON i.customer_id = c.id WHERE lower(c.name) LIKE :q GROUP BY c.name LIMIT 5""")
                .param("q", "%" + name.toLowerCase().trim() + "%")
                .query((rs, n) -> new NamedAmount(rs.getString(1), rs.getBigDecimal(2))).list();
    }

    @Tool(description = "Purchase orders that are not yet fully received (draft, pending approval, approved, partially received).")
    public List<OpenPo> openPurchaseOrders() {
        return jdbc.sql("""
                SELECT o.number, s.name, o.status, o.total, o.expected_date FROM purchase_orders o JOIN suppliers s ON s.id = o.supplier_id
                WHERE o.status IN ('DRAFT','PENDING_APPROVAL','APPROVED','PARTIALLY_RECEIVED') ORDER BY o.expected_date LIMIT 20""")
                .query((rs, n) -> new OpenPo(rs.getString(1), rs.getString(2), rs.getString(3), rs.getBigDecimal(4), rs.getString(5))).list();
    }

    @Tool(description = "Operating expenses grouped by category over the last N days.")
    public List<NamedAmount> expensesByCategory(@ToolParam(description = "Number of days to look back, e.g. 30") int days) {
        return jdbc.sql("SELECT category, sum(amount) FROM expenses WHERE expense_date >= current_date - :d GROUP BY category ORDER BY 2 DESC")
                .param("d", Math.max(days, 1)).query((rs, n) -> new NamedAmount(rs.getString(1), rs.getBigDecimal(2))).list();
    }

    @Tool(description = "Weekly cash-flow forecast for the next N weeks (opening cash, expected collections, supplier payments, expenses, closing cash).")
    public List<CashFlowWeek> cashFlowForecast(@ToolParam(description = "Number of weeks, 1-12") int weeks) {
        return cashFlow.forecast(Math.clamp(weeks, 1, 12)).weeks();
    }

    public record PeopleSummary(long headcount, long onLeaveToday, long pendingLeave, String lastPayrollPeriod, BigDecimal lastPayrollNet,
                                List<NamedAmount> salaryByDepartment) {
    }

    public record ProjectStatus(String code, String name, String status, BigDecimal budget, BigDecimal actualCost, BigDecimal hours,
                                int tasksOpen, String endDate) {
    }

    @Tool(description = "HR and payroll overview: headcount, people on leave today, pending leave requests, last posted payroll and monthly salary cost by department.")
    public PeopleSummary getPeopleSummary() {
        long headcount = jdbc.sql("SELECT count(*) FROM employees WHERE status <> 'TERMINATED'").query(Long.class).single();
        long onLeave = jdbc.sql("SELECT count(DISTINCT employee_id) FROM leave_requests WHERE status = 'APPROVED' AND current_date BETWEEN start_date AND end_date")
                .query(Long.class).single();
        long pending = jdbc.sql("SELECT count(*) FROM leave_requests WHERE status = 'PENDING'").query(Long.class).single();
        var last = jdbc.sql("SELECT period, net FROM payroll_runs WHERE status = 'POSTED' ORDER BY period DESC LIMIT 1")
                .query((rs, n) -> new NamedAmount(rs.getString(1), rs.getBigDecimal(2))).optional();
        List<NamedAmount> byDept = jdbc.sql("""
                SELECT coalesce(d.name, 'Unassigned'), sum(e.base_salary) FROM employees e LEFT JOIN departments d ON d.id = e.department_id
                WHERE e.status <> 'TERMINATED' GROUP BY 1 ORDER BY 2 DESC""")
                .query((rs, n) -> new NamedAmount(rs.getString(1), rs.getBigDecimal(2))).list();
        return new PeopleSummary(headcount, onLeave, pending, last.map(NamedAmount::name).orElse(null),
                last.map(NamedAmount::amount).orElse(null), byDept);
    }

    @Tool(description = "Projects with status, budget, actual cost to date (tagged expenses plus labour), hours logged, open tasks and end date.")
    public List<ProjectStatus> getProjects() {
        return jdbc.sql("""
                SELECT p.code, p.name, p.status, p.budget,
                       coalesce((SELECT sum(x.amount) FROM expenses x WHERE x.project_id = p.id), 0)
                     + coalesce((SELECT sum(t.hours * e.base_salary / 176) FROM timesheets t JOIN employees e ON e.id = t.employee_id
                                 WHERE t.project_id = p.id), 0),
                       coalesce((SELECT sum(t.hours) FROM timesheets t WHERE t.project_id = p.id), 0),
                       (SELECT count(*) FROM project_tasks k WHERE k.project_id = p.id AND k.status <> 'DONE'),
                       p.end_date
                FROM projects p ORDER BY p.code""")
                .query((rs, n) -> new ProjectStatus(rs.getString(1), rs.getString(2), rs.getString(3), rs.getBigDecimal(4),
                        rs.getBigDecimal(5).setScale(2, java.math.RoundingMode.HALF_UP), rs.getBigDecimal(6), rs.getInt(7),
                        rs.getString(8))).list();
    }
}
