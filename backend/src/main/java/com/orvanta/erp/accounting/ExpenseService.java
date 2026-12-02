package com.orvanta.erp.accounting;

import com.orvanta.erp.accounting.AccountingDtos.ExpenseRequest;
import com.orvanta.erp.accounting.LedgerService.Posting;
import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.CurrentUser;
import com.orvanta.erp.common.DocumentNumberService;
import com.orvanta.erp.common.Money;
import com.orvanta.erp.common.NotFoundException;
import com.orvanta.erp.partners.SupplierRepository;
import com.orvanta.erp.projects.ProjectRepository;
import java.time.LocalDate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ExpenseService {
    private final ExpenseRepository expenses;
    private final SupplierRepository suppliers;
    private final LedgerService ledger;
    private final DocumentNumberService numbers;
    private final AuditService audit;
    private final ProjectRepository projects;

    public ExpenseService(ExpenseRepository expenses, SupplierRepository suppliers, LedgerService ledger,
                          DocumentNumberService numbers, AuditService audit, ProjectRepository projects) {
        this.projects = projects;
        this.expenses = expenses;
        this.suppliers = suppliers;
        this.ledger = ledger;
        this.numbers = numbers;
        this.audit = audit;
    }

    @Transactional
    public Expense record(ExpenseRequest req) {
        Expense e = new Expense();
        e.setNumber(numbers.next("EXP"));
        e.setCategory(req.category());
        e.setDescription(req.description().trim());
        e.setSupplier(req.supplierId() == null ? null : suppliers.findById(req.supplierId()).orElseThrow(() -> new NotFoundException("Supplier", req.supplierId())));
        e.setProject(req.projectId() == null ? null : projects.findById(req.projectId()).orElseThrow(() -> new NotFoundException("Project", req.projectId())));
        e.setExpenseDate(req.expenseDate() == null ? LocalDate.now() : req.expenseDate());
        e.setAmount(Money.round(req.amount()));
        e.setPaymentMethod(req.paymentMethod());
        e.setCreatedBy(CurrentUser.username());
        expenses.save(e);
        ledger.post(e.getExpenseDate(), "%s: %s".formatted(e.getCategory().label, e.getDescription()), "EXPENSE", e.getNumber(),
                new Posting().dr(e.getCategory().accountCode, e.getAmount()).cr(Accounts.forMethod(e.getPaymentMethod()), e.getAmount()));
        audit.record("CREATED", "Expense", e.getId(), "Recorded %s %s: %s".formatted(e.getNumber(), e.getAmount(), e.getDescription()));
        return e;
    }
}
