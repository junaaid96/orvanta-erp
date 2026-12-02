package com.orvanta.erp.notify;

import com.orvanta.erp.common.events.DomainEvents.*;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/** Turns domain events into user notifications once the business transaction has committed. */
@Component
class NotificationEventListener {
    private final NotificationService notifications;

    NotificationEventListener(NotificationService notifications) {
        this.notifications = notifications;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(LowStockDetected e) {
        boolean out = e.onHand() <= 0;
        notifications.publishOnce("LOW_STOCK", out ? "critical" : "warning",
                (out ? "Out of stock: " : "Low stock: ") + e.name(),
                "%s has %d %s on hand (reorder level %d).".formatted(e.sku(), e.onHand(), e.unit(), e.reorderLevel()),
                "/inventory/products/" + e.productId(), "WAREHOUSE");
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(PurchaseOrderSubmitted e) {
        notifications.publish("APPROVAL_REQUIRED", "info", "Approval needed: " + e.number(),
                "%s requested a %s purchase from %s.".formatted(e.requestedBy(), e.total(), e.supplierName()),
                "/purchasing/orders/" + e.id(), "MANAGER");
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(PurchaseOrderApproved e) {
        notifications.publish("PO_APPROVED", "success", e.number() + " approved",
                "%s was approved by %s and is ready to receive.".formatted(e.number(), e.approvedBy()),
                "/purchasing/orders/" + e.id(), "WAREHOUSE");
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(InvoiceOverdue e) {
        notifications.publishOnce("INVOICE_OVERDUE", e.daysOverdue() > 30 ? "critical" : "warning",
                "Overdue: " + e.number(),
                "%s owes %s, %d days past due.".formatted(e.customerName(), e.balance(), e.daysOverdue()),
                "/sales/invoices/" + e.id(), "ACCOUNTANT");
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(LeaveRequested e) {
        notifications.publish("LEAVE_REQUESTED", "info", "Leave request: " + e.employeeName(),
                "%s asked for %d day(s) of %s leave from %s.".formatted(e.employeeName(), e.days(), e.leaveType().toLowerCase(), e.startDate()),
                "/hr/leave", "MANAGER");
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(LeaveDecided e) {
        notifications.publish("LEAVE_DECIDED", "APPROVED".equals(e.status()) ? "success" : "warning",
                "Leave %s: %s".formatted(e.status().toLowerCase(), e.employeeName()),
                "%s's leave was %s by %s.".formatted(e.employeeName(), e.status().toLowerCase(), e.decidedBy()),
                "/hr/leave", "ACCOUNTANT");
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(PayrollPosted e) {
        notifications.publish("PAYROLL_POSTED", "success", "Payroll %s posted".formatted(e.period()),
                "Net pay of %s for %d employees was posted to the ledger.".formatted(e.net(), e.employees()),
                "/hr/payroll/" + e.id(), "MANAGER");
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void on(PosSaleCompleted e) {
        if (e.total().compareTo(LARGE_POS_SALE) >= 0) {
            notifications.publish("LARGE_POS_SALE", "info", "Large till sale " + e.number(),
                    "%s rang up %s on register %s.".formatted(e.number(), e.total(), e.register()), "/pos/sales/" + e.id(), "MANAGER");
        }
    }

    private static final java.math.BigDecimal LARGE_POS_SALE = new java.math.BigDecimal("250000");
}
