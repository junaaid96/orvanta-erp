package com.orvanta.erp.accounting;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class AccountingDtos {
    private AccountingDtos() {
    }

    public record AccountView(Long id, String code, String name, AccountType type, String description, boolean system,
                              boolean active, BigDecimal balance) {
    }

    public record AccountRequest(@NotBlank @Pattern(regexp = "\\d{4}", message = "must be a 4 digit code") String code,
                                 @NotBlank @Size(max = 120) String name, @NotNull AccountType type,
                                 @Size(max = 255) String description, Boolean active) {
    }

    public record JournalLineView(Long accountId, String accountCode, String accountName, BigDecimal debit, BigDecimal credit,
                                  String description) {
    }

    public record JournalEntrySummary(Long id, String number, LocalDate entryDate, String memo, String sourceType, String sourceRef,
                                      BigDecimal total, String createdBy, Instant createdAt) {
        static JournalEntrySummary of(JournalEntry e) {
            return new JournalEntrySummary(e.getId(), e.getNumber(), e.getEntryDate(), e.getMemo(), e.getSourceType(), e.getSourceRef(),
                    e.getTotal(), e.getCreatedBy(), e.getCreatedAt());
        }
    }

    public record JournalEntryView(JournalEntrySummary entry, List<JournalLineView> lines) {
    }

    public record ManualLine(@NotBlank String accountCode, @NotNull @PositiveOrZero BigDecimal debit,
                             @NotNull @PositiveOrZero BigDecimal credit, @Size(max = 255) String description) {
    }

    public record ManualEntryRequest(LocalDate entryDate, @NotBlank @Size(max = 255) String memo,
                                     @NotEmpty @Size(min = 2) @Valid List<ManualLine> lines) {
    }

    public record ExpenseRequest(@NotNull ExpenseCategory category, @NotBlank @Size(max = 255) String description,
                                 Long supplierId, LocalDate expenseDate, @NotNull @Positive BigDecimal amount,
                                 @NotNull PaymentMethod paymentMethod, Long projectId) {
    }

    public record ExpenseView(Long id, String number, ExpenseCategory category, String categoryLabel, String description,
                              Long supplierId, String supplierName, LocalDate expenseDate, BigDecimal amount,
                              PaymentMethod paymentMethod, String createdBy, Long projectId, String projectName) {
        static ExpenseView of(Expense e) {
            return new ExpenseView(e.getId(), e.getNumber(), e.getCategory(), e.getCategory().label, e.getDescription(),
                    e.getSupplier() == null ? null : e.getSupplier().getId(), e.getSupplier() == null ? null : e.getSupplier().getName(),
                    e.getExpenseDate(), e.getAmount(), e.getPaymentMethod(), e.getCreatedBy(),
                    e.getProject() == null ? null : e.getProject().getId(), e.getProject() == null ? null : e.getProject().getName());
        }
    }

    // ---- reports
    public record TrialBalanceRow(String code, String name, AccountType type, BigDecimal debit, BigDecimal credit) {
    }

    public record TrialBalance(LocalDate asOf, List<TrialBalanceRow> rows, BigDecimal totalDebit, BigDecimal totalCredit, boolean balanced) {
    }

    public record StatementLine(String code, String name, BigDecimal amount) {
    }

    public record ProfitAndLoss(LocalDate from, LocalDate to, List<StatementLine> revenue, BigDecimal totalRevenue,
                                List<StatementLine> costOfSales, BigDecimal grossProfit, BigDecimal grossMarginPct,
                                List<StatementLine> operatingExpenses, BigDecimal totalOperatingExpenses, BigDecimal netProfit) {
    }

    public record BalanceSheet(LocalDate asOf, List<StatementLine> assets, BigDecimal totalAssets, List<StatementLine> liabilities,
                               BigDecimal totalLiabilities, List<StatementLine> equity, BigDecimal currentEarnings,
                               BigDecimal totalEquity, boolean balanced) {
    }

    public record LedgerRow(LocalDate date, String entryNumber, Long entryId, String memo, BigDecimal debit, BigDecimal credit,
                            BigDecimal runningBalance) {
    }

    public record AccountLedger(AccountView account, LocalDate from, LocalDate to, BigDecimal openingBalance, List<LedgerRow> rows,
                                BigDecimal closingBalance) {
    }
}
