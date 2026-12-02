package com.orvanta.erp.accounting;

import com.orvanta.erp.accounting.AccountingDtos.*;
import com.orvanta.erp.common.Money;
import com.orvanta.erp.common.NotFoundException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Financial statements computed straight from the general ledger (single source of truth). */
@Service
@Transactional(readOnly = true)
public class ReportService {
    private final JdbcClient jdbc;
    private final AccountRepository accounts;

    public ReportService(JdbcClient jdbc, AccountRepository accounts) {
        this.jdbc = jdbc;
        this.accounts = accounts;
    }

    private record Sums(long accountId, String code, String name, AccountType type, BigDecimal debit, BigDecimal credit) {
        BigDecimal natural() {
            BigDecimal net = debit.subtract(credit);
            return type.debitNormal ? net : net.negate();
        }
    }

    private List<Sums> sums(LocalDate from, LocalDate to) {
        return jdbc.sql("""
                SELECT a.id, a.code, a.name, a.type,
                       coalesce(sum(l.debit) FILTER (WHERE e.entry_date BETWEEN :from AND :to), 0) AS dr,
                       coalesce(sum(l.credit) FILTER (WHERE e.entry_date BETWEEN :from AND :to), 0) AS cr
                FROM accounts a
                LEFT JOIN journal_lines l ON l.account_id = a.id
                LEFT JOIN journal_entries e ON e.id = l.entry_id
                GROUP BY a.id ORDER BY a.code
                """).param("from", from).param("to", to)
                .query((rs, n) -> new Sums(rs.getLong(1), rs.getString(2), rs.getString(3), AccountType.valueOf(rs.getString(4)),
                        rs.getBigDecimal(5), rs.getBigDecimal(6))).list();
    }

    public Map<String, BigDecimal> balances(LocalDate asOf) {
        return sums(LocalDate.of(1900, 1, 1), asOf).stream().collect(Collectors.toMap(Sums::code, Sums::natural));
    }

    public List<AccountView> chartOfAccounts() {
        Map<String, BigDecimal> bal = balances(LocalDate.now().plusYears(100));
        return accounts.findAllByOrderByCodeAsc().stream().map(a -> new AccountView(a.getId(), a.getCode(), a.getName(), a.getType(),
                a.getDescription(), a.isSystem(), a.isActive(), bal.getOrDefault(a.getCode(), BigDecimal.ZERO))).toList();
    }

    public TrialBalance trialBalance(LocalDate asOf) {
        List<TrialBalanceRow> rows = new ArrayList<>();
        BigDecimal td = BigDecimal.ZERO;
        BigDecimal tc = BigDecimal.ZERO;
        for (Sums s : sums(LocalDate.of(1900, 1, 1), asOf)) {
            BigDecimal net = s.debit().subtract(s.credit());
            if (net.signum() == 0) {
                continue;
            }
            BigDecimal dr = net.signum() > 0 ? net : BigDecimal.ZERO;
            BigDecimal cr = net.signum() < 0 ? net.negate() : BigDecimal.ZERO;
            rows.add(new TrialBalanceRow(s.code(), s.name(), s.type(), dr, cr));
            td = td.add(dr);
            tc = tc.add(cr);
        }
        return new TrialBalance(asOf, rows, td, tc, td.compareTo(tc) == 0);
    }

    public ProfitAndLoss profitAndLoss(LocalDate from, LocalDate to) {
        List<Sums> s = sums(from, to);
        List<StatementLine> revenue = lines(s, AccountType.REVENUE, null);
        List<StatementLine> cos = s.stream().filter(x -> x.type() == AccountType.EXPENSE && x.code().startsWith("5"))
                .filter(x -> x.natural().signum() != 0).map(x -> new StatementLine(x.code(), x.name(), x.natural())).toList();
        List<StatementLine> opex = s.stream().filter(x -> x.type() == AccountType.EXPENSE && !x.code().startsWith("5"))
                .filter(x -> x.natural().signum() != 0).map(x -> new StatementLine(x.code(), x.name(), x.natural())).toList();
        BigDecimal totalRevenue = sum(revenue);
        BigDecimal gross = totalRevenue.subtract(sum(cos));
        BigDecimal totalOpex = sum(opex);
        BigDecimal margin = totalRevenue.signum() == 0 ? BigDecimal.ZERO
                : gross.multiply(Money.HUNDRED).divide(totalRevenue, 1, RoundingMode.HALF_UP);
        return new ProfitAndLoss(from, to, revenue, totalRevenue, cos, gross, margin, opex, totalOpex, gross.subtract(totalOpex));
    }

    public BalanceSheet balanceSheet(LocalDate asOf) {
        List<Sums> s = sums(LocalDate.of(1900, 1, 1), asOf);
        List<StatementLine> assets = lines(s, AccountType.ASSET, null);
        List<StatementLine> liabilities = lines(s, AccountType.LIABILITY, null);
        List<StatementLine> equity = lines(s, AccountType.EQUITY, null);
        BigDecimal earnings = s.stream().filter(x -> x.type() == AccountType.REVENUE).map(Sums::natural).reduce(BigDecimal.ZERO, BigDecimal::add)
                .subtract(s.stream().filter(x -> x.type() == AccountType.EXPENSE).map(Sums::natural).reduce(BigDecimal.ZERO, BigDecimal::add));
        BigDecimal ta = sum(assets);
        BigDecimal tl = sum(liabilities);
        BigDecimal te = sum(equity).add(earnings);
        return new BalanceSheet(asOf, assets, ta, liabilities, tl, equity, earnings, te, ta.compareTo(tl.add(te)) == 0);
    }

    public AccountLedger ledger(String code, LocalDate from, LocalDate to) {
        Account a = accounts.findByCode(code).orElseThrow(() -> new NotFoundException("Account", code));
        boolean debitNormal = a.getType().debitNormal;
        BigDecimal opening = jdbc.sql("""
                SELECT coalesce(sum(l.debit - l.credit), 0) FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id
                WHERE l.account_id = :a AND e.entry_date < :from
                """).param("a", a.getId()).param("from", from).query(BigDecimal.class).single();
        if (!debitNormal) {
            opening = opening.negate();
        }
        BigDecimal[] running = {opening};
        List<LedgerRow> rows = jdbc.sql("""
                SELECT e.entry_date, e.number, e.id, coalesce(l.description, e.memo) AS memo, l.debit, l.credit
                FROM journal_lines l JOIN journal_entries e ON e.id = l.entry_id
                WHERE l.account_id = :a AND e.entry_date BETWEEN :from AND :to ORDER BY e.entry_date, e.id, l.id
                """).param("a", a.getId()).param("from", from).param("to", to)
                .query((rs, n) -> {
                    BigDecimal dr = rs.getBigDecimal(5);
                    BigDecimal cr = rs.getBigDecimal(6);
                    running[0] = running[0].add(debitNormal ? dr.subtract(cr) : cr.subtract(dr));
                    return new LedgerRow(rs.getDate(1).toLocalDate(), rs.getString(2), rs.getLong(3), rs.getString(4), dr, cr, running[0]);
                }).list();
        AccountView view = new AccountView(a.getId(), a.getCode(), a.getName(), a.getType(), a.getDescription(), a.isSystem(), a.isActive(), running[0]);
        return new AccountLedger(view, from, to, opening, rows, running[0]);
    }

    private static List<StatementLine> lines(List<Sums> s, AccountType type, String prefix) {
        return s.stream().filter(x -> x.type() == type).filter(x -> prefix == null || x.code().startsWith(prefix))
                .filter(x -> x.natural().signum() != 0).map(x -> new StatementLine(x.code(), x.name(), x.natural())).toList();
    }

    private static BigDecimal sum(List<StatementLine> lines) {
        return lines.stream().map(StatementLine::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
