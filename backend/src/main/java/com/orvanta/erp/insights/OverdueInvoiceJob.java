package com.orvanta.erp.insights;

import com.orvanta.erp.common.events.DomainEvents.InvoiceOverdue;
import com.orvanta.erp.sales.InvoiceRepository;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Raises an InvoiceOverdue event for each overdue invoice (hourly; notifications are de-duplicated). */
@Component
class OverdueInvoiceJob {
    private final InvoiceRepository invoices;
    private final ApplicationEventPublisher events;

    OverdueInvoiceJob(InvoiceRepository invoices, ApplicationEventPublisher events) {
        this.invoices = invoices;
        this.events = events;
    }

    @Scheduled(initialDelay = 60_000, fixedDelay = 3_600_000)
    @Transactional(readOnly = true)
    public void run() {
        LocalDate today = LocalDate.now();
        invoices.overdue(today).stream().limit(20).forEach(i -> events.publishEvent(new InvoiceOverdue(i.getId(), i.getNumber(),
                i.getCustomer().getName(), i.balance(), ChronoUnit.DAYS.between(i.getDueDate(), today))));
    }
}
