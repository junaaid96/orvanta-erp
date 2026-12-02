package com.orvanta.erp.pos;

import com.orvanta.erp.accounting.Accounts;
import com.orvanta.erp.accounting.LedgerService;
import com.orvanta.erp.accounting.LedgerService.Posting;
import com.orvanta.erp.accounting.PaymentMethod;
import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.common.CurrentUser;
import com.orvanta.erp.common.DocumentNumberService;
import com.orvanta.erp.common.Money;
import com.orvanta.erp.common.NotFoundException;
import com.orvanta.erp.common.PageResponse;
import com.orvanta.erp.pos.PosDtos.*;
import com.orvanta.erp.security.UserRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Register sessions: open with a float, cash in / out, X report any time, close with a counted drawer (Z report). */
@Service
@Transactional(readOnly = true)
public class PosSessionService {
    private final PosSessionRepository sessions;
    private final PosCashMovementRepository cash;
    private final PosSetupService setup;
    private final UserRepository users;
    private final DocumentNumberService numbers;
    private final LedgerService ledger;
    private final AuditService audit;
    private final JdbcClient jdbc;

    PosSessionService(PosSessionRepository sessions, PosCashMovementRepository cash, PosSetupService setup, UserRepository users,
                      DocumentNumberService numbers, LedgerService ledger, AuditService audit, JdbcClient jdbc) {
        this.sessions = sessions;
        this.cash = cash;
        this.setup = setup;
        this.users = users;
        this.numbers = numbers;
        this.ledger = ledger;
        this.audit = audit;
        this.jdbc = jdbc;
    }

    static SessionSummary summary(PosSession s, long count, BigDecimal total, BigDecimal expected) {
        PosRegister r = s.getRegister();
        return new SessionSummary(s.getId(), s.getNumber(), r.getId(), r.getCode(), r.getName(), r.getOutlet().getName(), s.getCashier(),
                s.getCashierName(), s.getStatus(), s.getOpenedAt(), s.getClosedAt(), s.getOpeningFloat(),
                s.getStatus() == PosSession.Status.CLOSED ? s.getExpectedCash() : expected, s.getCountedCash(), s.getOverShort(), count,
                Money.round(total));
    }

    private static boolean supervisor() {
        return CurrentUser.hasRole("ADMIN") || CurrentUser.hasRole("MANAGER");
    }

    PosSession require(Long id) {
        return sessions.findDetailedById(id).orElseThrow(() -> new NotFoundException("Register session", id));
    }

    /** The session must be open and operated by the caller (a supervisor may act on any till). */
    PosSession requireOpenForCaller(Long id) {
        PosSession s = require(id);
        if (s.getStatus() != PosSession.Status.OPEN) {
            throw new BusinessException("Register session %s is closed".formatted(s.getNumber()));
        }
        if (!s.getCashier().equalsIgnoreCase(CurrentUser.username()) && !supervisor()) {
            throw new BusinessException("Session %s belongs to %s".formatted(s.getNumber(), s.getCashierName()));
        }
        return s;
    }

    @Transactional
    public SessionSummary open(OpenSessionRequest req) {
        return open(req, Instant.now());
    }

    @Transactional
    public SessionSummary open(OpenSessionRequest req, Instant at) {
        PosRegister r = setup.register(req.registerId());
        if (sessions.existsByRegisterIdAndStatus(r.getId(), PosSession.Status.OPEN)) {
            throw new BusinessException("Register %s already has an open session".formatted(r.getCode()));
        }
        String username = CurrentUser.username();
        sessions.findByStatus(PosSession.Status.OPEN).stream().filter(o -> o.getCashier().equalsIgnoreCase(username)).findFirst()
                .ifPresent(o -> {
                    throw new BusinessException("You already have session %s open on %s".formatted(o.getNumber(), o.getRegister().getCode()));
                });
        PosSession s = new PosSession();
        s.setNumber(numbers.next("SES"));
        s.setRegister(r);
        s.setCashier(username);
        s.setCashierName(users.findByUsernameIgnoreCase(username).map(u -> u.getFullName()).orElse(username));
        s.setOpenedAt(at);
        s.setOpeningFloat(Money.round(req.openingFloat()));
        sessions.saveAndFlush(s);
        audit.record("OPENED", "PosSession", s.getId(), "Opened %s on %s with float %s".formatted(s.getNumber(), r.getCode(), s.getOpeningFloat()));
        return summary(s, 0, BigDecimal.ZERO, s.getOpeningFloat());
    }

    @Transactional
    public CashMoveView moveCash(Long sessionId, CashMoveRequest req) {
        return moveCash(sessionId, req, Instant.now());
    }

    @Transactional
    public CashMoveView moveCash(Long sessionId, CashMoveRequest req, Instant at) {
        PosSession s = requireOpenForCaller(sessionId);
        BigDecimal amount = Money.round(req.amount());
        if (req.type() == PosCashMovement.Type.OUT && amount.compareTo(expectedCash(s)) > 0) {
            throw new BusinessException("Only %s cash is in the drawer".formatted(expectedCash(s)));
        }
        PosCashMovement m = new PosCashMovement();
        m.setSession(s);
        m.setType(req.type());
        m.setAmount(amount);
        m.setReason(req.reason().trim());
        m.setCreatedBy(CurrentUser.username());
        m.setCreatedAt(at);
        cash.save(m);
        audit.record("CASH_" + req.type(), "PosSession", s.getId(), "Cash %s %s: %s".formatted(req.type().name().toLowerCase(), amount, m.getReason()));
        return new CashMoveView(m.getId(), m.getType(), m.getAmount(), m.getReason(), m.getCreatedBy(), m.getCreatedAt());
    }

    @Transactional
    public SessionReport close(Long sessionId, CloseSessionRequest req) {
        return close(sessionId, req, Instant.now());
    }

    @Transactional
    public SessionReport close(Long sessionId, CloseSessionRequest req, Instant at) {
        PosSession s = requireOpenForCaller(sessionId);
        BigDecimal expected = expectedCash(s);
        BigDecimal counted = Money.round(req.countedCash());
        BigDecimal diff = counted.subtract(expected);
        s.setStatus(PosSession.Status.CLOSED);
        s.setClosedAt(at);
        s.setExpectedCash(expected);
        s.setCountedCash(counted);
        s.setOverShort(diff);
        s.setClosingNote(req.note());
        if (diff.signum() != 0) {
            LocalDate date = LocalDate.ofInstant(at, ZoneId.systemDefault());
            String memo = "Till %s on %s (%s)".formatted(diff.signum() > 0 ? "over" : "short", s.getRegister().getCode(), s.getNumber());
            ledger.post(date, memo, "POS_SESSION", s.getNumber(), new Posting().dr(Accounts.CASH, diff).cr(Accounts.CASH_OVER_SHORT, diff));
        }
        audit.record("CLOSED", "PosSession", s.getId(), "Closed %s: expected %s, counted %s, over/short %s"
                .formatted(s.getNumber(), expected, counted, diff));
        return report(s);
    }

    public SessionReport report(Long id) {
        return report(require(id));
    }

    public SessionSummary current(Long registerId) {
        return sessions.findByStatus(PosSession.Status.OPEN).stream().filter(s -> s.getRegister().getId().equals(registerId)).findFirst()
                .map(s -> {
                    Totals t = totals(s.getId());
                    return summary(s, t.count, t.total, expectedCash(s));
                }).orElse(null);
    }

    public PageResponse<SessionSummary> search(Long registerId, PosSession.Status status, int page, int size) {
        var result = sessions.search(registerId, status, PageRequest.of(page, Math.min(size, 100)));
        List<Long> ids = result.getContent().stream().map(PosSession::getId).toList();
        Map<Long, Totals> totals = ids.isEmpty() ? Map.of() : jdbc.sql("""
                SELECT session_id, count(*) AS n, COALESCE(sum(total), 0) AS t FROM pos_sales WHERE session_id IN (:ids) GROUP BY session_id
                """).param("ids", ids).query((rs, i) -> Map.entry(rs.getLong("session_id"), new Totals(rs.getLong("n"), rs.getBigDecimal("t"))))
                .list().stream().collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
        return PageResponse.of(result, s -> {
            Totals t = totals.getOrDefault(s.getId(), new Totals(0, BigDecimal.ZERO));
            return summary(s, t.count, t.total, s.getStatus() == PosSession.Status.OPEN ? expectedCash(s) : s.getExpectedCash());
        });
    }

    private record Totals(long count, BigDecimal total) {
    }

    private Totals totals(Long sessionId) {
        return jdbc.sql("SELECT count(*) AS n, COALESCE(sum(total), 0) AS t FROM pos_sales WHERE session_id = :s").param("s", sessionId)
                .query((rs, i) -> new Totals(rs.getLong("n"), rs.getBigDecimal("t"))).single();
    }

    private BigDecimal sum(String sql, Long sessionId) {
        return Money.round(jdbc.sql(sql).param("s", sessionId).query(BigDecimal.class).single());
    }

    BigDecimal expectedCash(PosSession s) {
        return Money.round(s.getOpeningFloat().add(cashSales(s.getId())).subtract(cashRefunds(s.getId()))
                .add(cashMoves(s.getId(), "IN")).subtract(cashMoves(s.getId(), "OUT")));
    }

    private BigDecimal cashSales(Long id) {
        return sum("SELECT COALESCE(sum(p.amount), 0) FROM pos_payments p JOIN pos_sales s ON s.id = p.sale_id WHERE s.session_id = :s AND p.method = 'CASH'", id);
    }

    private BigDecimal cashRefunds(Long id) {
        return sum("SELECT COALESCE(sum(total), 0) FROM pos_refunds WHERE session_id = :s AND method = 'CASH'", id);
    }

    private BigDecimal cashMoves(Long id, String type) {
        return Money.round(jdbc.sql("SELECT COALESCE(sum(amount), 0) FROM pos_cash_movements WHERE session_id = :s AND type = :t")
                .param("s", id).param("t", type).query(BigDecimal.class).single());
    }

    private SessionReport report(PosSession s) {
        Long id = s.getId();
        record SaleAgg(long n, BigDecimal gross, BigDecimal disc, BigDecimal net, BigDecimal tax, BigDecimal total) {
        }
        SaleAgg a = jdbc.sql("""
                SELECT count(*) AS n, COALESCE(sum(gross), 0) AS gross, COALESCE(sum(line_discount + cart_discount + loyalty_discount), 0) AS disc,
                       COALESCE(sum(net_amount), 0) AS net, COALESCE(sum(tax), 0) AS tax, COALESCE(sum(total), 0) AS total
                FROM pos_sales WHERE session_id = :s
                """).param("s", id).query((rs, i) -> new SaleAgg(rs.getLong("n"), rs.getBigDecimal("gross"), rs.getBigDecimal("disc"),
                rs.getBigDecimal("net"), rs.getBigDecimal("tax"), rs.getBigDecimal("total"))).single();
        long items = jdbc.sql("SELECT COALESCE(sum(l.quantity), 0) FROM pos_sale_lines l JOIN pos_sales s ON s.id = l.sale_id WHERE s.session_id = :s")
                .param("s", id).query(Long.class).single();
        List<MethodTotal> methods = jdbc.sql("""
                SELECT p.method, count(*) AS n, sum(p.amount) AS amount FROM pos_payments p JOIN pos_sales s ON s.id = p.sale_id
                WHERE s.session_id = :s GROUP BY p.method ORDER BY sum(p.amount) DESC
                """).param("s", id).query((rs, i) -> new MethodTotal(PaymentMethod.valueOf(rs.getString("method")), rs.getLong("n"),
                Money.round(rs.getBigDecimal("amount")))).list();
        long refunds = jdbc.sql("SELECT count(*) FROM pos_refunds WHERE session_id = :s").param("s", id).query(Long.class).single();
        BigDecimal refundTotal = sum("SELECT COALESCE(sum(total), 0) FROM pos_refunds WHERE session_id = :s", id);
        List<CashMoveView> moves = cash.findBySessionIdOrderByCreatedAt(id).stream()
                .map(m -> new CashMoveView(m.getId(), m.getType(), m.getAmount(), m.getReason(), m.getCreatedBy(), m.getCreatedAt())).toList();
        BigDecimal expected = s.getStatus() == PosSession.Status.CLOSED ? s.getExpectedCash() : expectedCash(s);
        String journal = jdbc.sql("SELECT number FROM journal_entries WHERE source_type = 'POS_SESSION' AND source_ref = :r")
                .param("r", s.getNumber()).query(String.class).optional().orElse(null);
        return new SessionReport(summary(s, a.n(), a.total(), expected), s.getStatus() == PosSession.Status.OPEN ? "X" : "Z", a.n(), items,
                Money.round(a.gross()), Money.round(a.disc()), Money.round(a.net()), Money.round(a.tax()), Money.round(a.total()), refunds,
                refundTotal, cashSales(id), cashRefunds(id), cashMoves(id, "IN"), cashMoves(id, "OUT"), expected, methods, moves, journal);
    }
}
