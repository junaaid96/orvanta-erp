package com.orvanta.erp.common.events;

import java.math.BigDecimal;

/**
 * Domain events raised by business modules. Publishers don't know who listens (notifications, analytics, ...),
 * which keeps modules decoupled (open/closed principle).
 */
public final class DomainEvents {
    private DomainEvents() {
    }

    public record LowStockDetected(Long productId, String sku, String name, String unit, int onHand, int reorderLevel) {
    }

    public record PurchaseOrderSubmitted(Long id, String number, String requestedBy, BigDecimal total, String supplierName) {
    }

    public record PurchaseOrderApproved(Long id, String number, String approvedBy) {
    }

    public record InvoiceOverdue(Long id, String number, String customerName, BigDecimal balance, long daysOverdue) {
    }

    public record LeaveRequested(Long id, String employeeName, String leaveType, java.time.LocalDate startDate, int days) {
    }

    public record LeaveDecided(Long id, String employeeName, String status, String decidedBy) {
    }

    public record PayrollPosted(Long id, String period, BigDecimal net, int employees) {
    }

    public record PosSaleCompleted(Long id, String number, String register, BigDecimal total) {
    }
}
