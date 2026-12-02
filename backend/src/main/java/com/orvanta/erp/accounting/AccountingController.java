package com.orvanta.erp.accounting;

import com.orvanta.erp.accounting.AccountingDtos.*;
import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.common.Csv;
import com.orvanta.erp.common.NotFoundException;
import com.orvanta.erp.common.PageResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.format.annotation.DateTimeFormat.ISO;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Accounting")
@RestController
@RequestMapping("/api/accounting")
@PreAuthorize("hasAnyRole('ADMIN','MANAGER','ACCOUNTANT')")
public class AccountingController {
    private static final LocalDate MIN = LocalDate.of(2000, 1, 1);
    private final ReportService reports;
    private final LedgerService ledger;
    private final ExpenseService expenseService;
    private final AccountRepository accounts;
    private final JournalEntryRepository entries;
    private final ExpenseRepository expenses;
    private final AuditService audit;

    public AccountingController(ReportService reports, LedgerService ledger, ExpenseService expenseService, AccountRepository accounts,
                                JournalEntryRepository entries, ExpenseRepository expenses, AuditService audit) {
        this.reports = reports;
        this.ledger = ledger;
        this.expenseService = expenseService;
        this.accounts = accounts;
        this.entries = entries;
        this.expenses = expenses;
        this.audit = audit;
    }

    // ---- chart of accounts
    @GetMapping("/accounts")
    public List<AccountView> accounts() {
        return reports.chartOfAccounts();
    }

    @PostMapping("/accounts")
    @PreAuthorize("hasAnyRole('ADMIN','ACCOUNTANT')")
    @Transactional
    public AccountView createAccount(@Valid @RequestBody AccountRequest req) {
        if (accounts.existsByCode(req.code())) {
            throw new BusinessException("Account code %s already exists".formatted(req.code()));
        }
        Account a = new Account();
        a.setCode(req.code());
        a.setName(req.name().trim());
        a.setType(req.type());
        a.setDescription(req.description());
        a.setActive(req.active() == null || req.active());
        accounts.save(a);
        audit.record("CREATED", "Account", a.getId(), "Created account %s %s".formatted(a.getCode(), a.getName()));
        return new AccountView(a.getId(), a.getCode(), a.getName(), a.getType(), a.getDescription(), false, a.isActive(), BigDecimal.ZERO);
    }

    // ---- journal
    @GetMapping("/journal")
    @Transactional(readOnly = true)
    public PageResponse<JournalEntrySummary> journal(@RequestParam(defaultValue = "") String q,
                                                     @RequestParam(defaultValue = "") String source,
                                                     @RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate from,
                                                     @RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate to,
                                                     @RequestParam(defaultValue = "0") int page,
                                                     @RequestParam(defaultValue = "25") int size) {
        return PageResponse.of(entries.search(q.trim().toLowerCase(), source, from == null ? MIN : from, to == null ? LocalDate.now().plusYears(50) : to,
                PageRequest.of(page, Math.min(size, 500), Sort.by(Sort.Direction.DESC, "entryDate", "id"))), JournalEntrySummary::of);
    }

    @GetMapping("/journal/{id}")
    @Transactional(readOnly = true)
    public JournalEntryView entry(@PathVariable Long id) {
        JournalEntry e = entries.findWithLines(id).orElseThrow(() -> new NotFoundException("Journal entry", id));
        return new JournalEntryView(JournalEntrySummary.of(e), e.getLines().stream().map(l -> new JournalLineView(l.getAccount().getId(),
                l.getAccount().getCode(), l.getAccount().getName(), l.getDebit(), l.getCredit(), l.getDescription())).toList());
    }

    @PostMapping("/journal")
    @PreAuthorize("hasAnyRole('ADMIN','ACCOUNTANT')")
    @Transactional
    public JournalEntrySummary manual(@Valid @RequestBody ManualEntryRequest req) {
        List<LedgerService.Line> lines = req.lines().stream().map(l -> new LedgerService.Line(l.accountCode(), l.debit(), l.credit(), l.description())).toList();
        return JournalEntrySummary.of(ledger.post(req.entryDate() == null ? LocalDate.now() : req.entryDate(), req.memo(), "MANUAL", null, lines));
    }

    // ---- expenses
    @GetMapping("/expenses")
    @Transactional(readOnly = true)
    public PageResponse<ExpenseView> expenses(@RequestParam(defaultValue = "") String q,
                                              @RequestParam(required = false) ExpenseCategory category,
                                              @RequestParam(defaultValue = "0") int page,
                                              @RequestParam(defaultValue = "20") int size) {
        return PageResponse.of(expenses.search(q.trim().toLowerCase(), category, MIN, LocalDate.now().plusYears(50),
                PageRequest.of(page, Math.min(size, 500), Sort.by(Sort.Direction.DESC, "expenseDate", "id"))), ExpenseView::of);
    }

    @PostMapping("/expenses")
    @Transactional
    public ExpenseView createExpense(@Valid @RequestBody ExpenseRequest req) {
        return ExpenseView.of(expenseService.record(req));
    }

    // ---- reports
    @GetMapping("/reports/trial-balance")
    public TrialBalance trialBalance(@RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate asOf) {
        return reports.trialBalance(asOf == null ? LocalDate.now() : asOf);
    }

    @GetMapping("/reports/trial-balance/export")
    public ResponseEntity<byte[]> trialBalanceCsv(@RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate asOf) {
        TrialBalance tb = trialBalance(asOf);
        return Csv.download("trial-balance-" + tb.asOf() + ".csv", List.of("Code", "Account", "Type", "Debit", "Credit"), tb.rows(),
                r -> List.of(r.code(), r.name(), r.type(), r.debit(), r.credit()));
    }

    @GetMapping("/reports/profit-and-loss")
    public ProfitAndLoss profitAndLoss(@RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate from,
                                       @RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate to) {
        LocalDate end = to == null ? LocalDate.now() : to;
        return reports.profitAndLoss(from == null ? end.withDayOfYear(1) : from, end);
    }

    @GetMapping("/reports/balance-sheet")
    public BalanceSheet balanceSheet(@RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate asOf) {
        return reports.balanceSheet(asOf == null ? LocalDate.now() : asOf);
    }

    @GetMapping("/reports/ledger/{code}")
    public AccountLedger ledger(@PathVariable String code,
                                @RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate from,
                                @RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate to) {
        LocalDate end = to == null ? LocalDate.now() : to;
        return reports.ledger(code, from == null ? end.minusMonths(3) : from, end);
    }
}
