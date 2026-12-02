package com.orvanta.erp.dashboard;

import com.orvanta.erp.audit.AuditService.AuditEntry;
import java.math.BigDecimal;
import java.util.List;

public final class DashboardDtos {
    private DashboardDtos() {
    }

    public record Kpis(BigDecimal revenueMtd, BigDecimal revenuePrevMonth, BigDecimal revenueYtd, BigDecimal grossProfitMtd,
                       BigDecimal grossMarginPct, BigDecimal expensesMtd, BigDecimal netProfitMtd, BigDecimal cashBalance,
                       BigDecimal receivables, BigDecimal overdueReceivables, BigDecimal payables, BigDecimal inventoryValue,
                       long lowStockCount, long openSalesOrders, long openPurchaseOrders, long pendingApprovals, long overdueInvoices) {
    }

    public record MonthPoint(String month, BigDecimal revenue, BigDecimal expenses, BigDecimal profit) {
    }

    public record NamedValue(String name, BigDecimal value) {
    }

    public record StatusCount(String status, long count) {
    }

    public record Dashboard(Kpis kpis, List<MonthPoint> monthly, List<NamedValue> salesByCategory, List<NamedValue> topProducts,
                            List<NamedValue> topCustomers, List<StatusCount> orderStatus, List<AuditEntry> recentActivity) {
    }
}
