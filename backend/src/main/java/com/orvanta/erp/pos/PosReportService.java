package com.orvanta.erp.pos;

import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.common.Money;
import com.orvanta.erp.pos.PosDtos.Bucket;
import com.orvanta.erp.pos.PosDtos.PosReport;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** POS analytics: by cashier, register, hour of day, payment method, day and product. Every breakdown is one GROUP BY. */
@Service
@Transactional(readOnly = true)
public class PosReportService {
    private final JdbcClient jdbc;

    PosReportService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public PosReport report(LocalDate from, LocalDate to, Long outletId) {
        if (to.isBefore(from)) {
            throw new BusinessException("'to' must be on or after 'from'");
        }
        String tz = ZoneId.systemDefault().getId();
        String scope = """
                FROM pos_sales s JOIN pos_registers r ON r.id = s.register_id
                WHERE (s.sold_at AT TIME ZONE :tz)::date BETWEEN :from AND :to AND (CAST(:outlet AS BIGINT) IS NULL OR r.outlet_id = :outlet)
                """;
        record Head(long n, BigDecimal revenue, BigDecimal net, BigDecimal tax, BigDecimal disc, BigDecimal refunds) {
        }
        Head h = q("SELECT count(*) n, COALESCE(sum(s.total),0) revenue, COALESCE(sum(s.net_amount),0) net, COALESCE(sum(s.tax),0) tax, "
                + "COALESCE(sum(s.line_discount + s.cart_discount + s.loyalty_discount),0) disc, COALESCE(sum(s.refunded_total),0) refunds " + scope,
                tz, from, to, outletId).query((rs, i) -> new Head(rs.getLong("n"), rs.getBigDecimal("revenue"), rs.getBigDecimal("net"),
                rs.getBigDecimal("tax"), rs.getBigDecimal("disc"), rs.getBigDecimal("refunds"))).single();
        long items = q("SELECT COALESCE(sum(l.quantity),0) FROM pos_sale_lines l JOIN pos_sales s ON s.id = l.sale_id "
                + "JOIN pos_registers r ON r.id = s.register_id " + scope.substring(scope.indexOf("WHERE")), tz, from, to, outletId)
                .query(Long.class).single();
        BigDecimal avg = h.n() == 0 ? BigDecimal.ZERO : h.revenue().divide(BigDecimal.valueOf(h.n()), 2, RoundingMode.HALF_UP);

        List<Bucket> byCashier = buckets("SELECT s.cashier k, COALESCE(u.full_name, s.cashier) l, count(*) n, sum(s.total) a "
                + scope.replace("WHERE", "LEFT JOIN users u ON lower(u.username) = lower(s.cashier) WHERE")
                + " GROUP BY s.cashier, u.full_name ORDER BY a DESC", tz, from, to, outletId);
        List<Bucket> byRegister = buckets("SELECT r.code k, r.name l, count(*) n, sum(s.total) a " + scope
                + " GROUP BY r.code, r.name ORDER BY r.code", tz, from, to, outletId);
        List<Bucket> byHour = buckets("SELECT lpad(extract(hour FROM s.sold_at AT TIME ZONE :tz)::int::text, 2, '0') k, "
                + "lpad(extract(hour FROM s.sold_at AT TIME ZONE :tz)::int::text, 2, '0') || ':00' l, count(*) n, sum(s.total) a "
                + scope + " GROUP BY 1, 2 ORDER BY 1", tz, from, to, outletId);
        List<Bucket> byMethod = buckets("SELECT p.method k, p.method l, count(*) n, sum(p.amount) a FROM pos_payments p "
                + "JOIN pos_sales s ON s.id = p.sale_id JOIN pos_registers r ON r.id = s.register_id "
                + scope.substring(scope.indexOf("WHERE")) + " GROUP BY p.method ORDER BY a DESC", tz, from, to, outletId);
        List<Bucket> byDay = buckets("SELECT to_char((s.sold_at AT TIME ZONE :tz)::date, 'YYYY-MM-DD') k, "
                + "to_char((s.sold_at AT TIME ZONE :tz)::date, 'DD Mon') l, count(*) n, sum(s.total) a "
                + scope + " GROUP BY 1, 2 ORDER BY 1", tz, from, to, outletId);
        List<Bucket> top = buckets("SELECT l.sku k, l.name l, sum(l.quantity) n, sum(l.total) a FROM pos_sale_lines l "
                + "JOIN pos_sales s ON s.id = l.sale_id JOIN pos_registers r ON r.id = s.register_id "
                + scope.substring(scope.indexOf("WHERE")) + " GROUP BY l.sku, l.name ORDER BY a DESC LIMIT 8", tz, from, to, outletId);
        return new PosReport(from, to, h.n(), items, Money.round(h.revenue()), Money.round(h.net()), Money.round(h.tax()),
                Money.round(h.disc()), Money.round(h.refunds()), avg, byCashier, byRegister, byHour, byMethod, byDay, top);
    }

    private JdbcClient.StatementSpec q(String sql, String tz, LocalDate from, LocalDate to, Long outlet) {
        return jdbc.sql(sql).param("tz", tz).param("from", from).param("to", to).param("outlet", outlet, java.sql.Types.BIGINT);
    }

    private List<Bucket> buckets(String sql, String tz, LocalDate from, LocalDate to, Long outlet) {
        return q(sql, tz, from, to, outlet).query((rs, i) -> new Bucket(rs.getString("k"), rs.getString("l"), rs.getLong("n"),
                Money.round(rs.getBigDecimal("a")))).list();
    }
}
