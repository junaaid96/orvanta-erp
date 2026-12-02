package com.orvanta.erp.accounting;

import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.common.CurrentUser;
import com.orvanta.erp.common.DocumentNumberService;
import com.orvanta.erp.common.Money;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The only way money moves: balanced, immutable double-entry journal postings. */
@Service
public class LedgerService {
    private final AccountRepository accounts;
    private final JournalEntryRepository entries;
    private final DocumentNumberService numbers;
    private final AuditService audit;
    private final Map<String, Long> accountIds = new ConcurrentHashMap<>();

    public LedgerService(AccountRepository accounts, JournalEntryRepository entries, DocumentNumberService numbers, AuditService audit) {
        this.accounts = accounts;
        this.entries = entries;
        this.numbers = numbers;
        this.audit = audit;
    }

    public record Line(String accountCode, BigDecimal debit, BigDecimal credit, String description) {
        public static Line dr(String code, BigDecimal amount) {
            return new Line(code, amount, BigDecimal.ZERO, null);
        }

        public static Line cr(String code, BigDecimal amount) {
            return new Line(code, BigDecimal.ZERO, amount, null);
        }
    }

    /** Fluent builder for postings. */
    public static final class Posting {
        private final List<Line> lines = new ArrayList<>();

        public Posting dr(String code, BigDecimal amount) {
            if (amount != null && amount.signum() != 0) {
                lines.add(amount.signum() > 0 ? Line.dr(code, amount) : Line.cr(code, amount.negate()));
            }
            return this;
        }

        public Posting cr(String code, BigDecimal amount) {
            if (amount != null && amount.signum() != 0) {
                lines.add(amount.signum() > 0 ? Line.cr(code, amount) : Line.dr(code, amount.negate()));
            }
            return this;
        }

        public List<Line> lines() {
            return lines;
        }
    }

    @Transactional
    public JournalEntry post(LocalDate date, String memo, String sourceType, String sourceRef, List<Line> lines) {
        BigDecimal debit = BigDecimal.ZERO;
        BigDecimal credit = BigDecimal.ZERO;
        for (Line l : lines) {
            debit = debit.add(Money.nz(l.debit()));
            credit = credit.add(Money.nz(l.credit()));
        }
        debit = Money.round(debit);
        credit = Money.round(credit);
        if (lines.size() < 2) {
            throw new BusinessException("A journal entry needs at least two lines");
        }
        if (debit.compareTo(credit) != 0) {
            throw new BusinessException("Journal entry is not balanced: debits %s vs credits %s".formatted(debit, credit));
        }
        if (debit.signum() == 0) {
            throw new BusinessException("Journal entry amount must be greater than zero");
        }
        JournalEntry entry = new JournalEntry();
        entry.setNumber(numbers.next("JE"));
        entry.setEntryDate(date);
        entry.setMemo(memo);
        entry.setSourceType(sourceType);
        entry.setSourceRef(sourceRef);
        entry.setTotal(debit);
        entry.setCreatedBy(CurrentUser.username());
        for (Line l : lines) {
            JournalLine jl = new JournalLine();
            jl.setEntry(entry);
            jl.setAccount(accounts.getReferenceById(accountId(l.accountCode())));
            jl.setDebit(Money.round(l.debit()));
            jl.setCredit(Money.round(l.credit()));
            jl.setDescription(l.description());
            entry.getLines().add(jl);
        }
        entries.save(entry);
        audit.record("POSTED", "JournalEntry", entry.getId(), "%s %s: %s (%s)".formatted(entry.getNumber(), sourceType, memo, debit));
        return entry;
    }

    @Transactional
    public JournalEntry post(LocalDate date, String memo, String sourceType, String sourceRef, Posting posting) {
        return post(date, memo, sourceType, sourceRef, posting.lines());
    }

    private Long accountId(String code) {
        return accountIds.computeIfAbsent(code, c -> accounts.findByCode(c)
                .filter(Account::isActive)
                .orElseThrow(() -> new BusinessException("Unknown or inactive account " + c)).getId());
    }
}
