package com.orvanta.erp.insights;

import com.orvanta.erp.insights.InsightDtos.*;
import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.DoubleSummaryStatistics;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Statistical anomaly detection on expenses and journal entries:
 * z-score outliers per category, probable duplicate payments, weekend/after-hours manual postings and unusually large manual entries.
 */
@Service
@Transactional(readOnly = true)
public class AnomalyService {
    static final double Z_THRESHOLD = 2.5;
    private final JdbcClient jdbc;

    public AnomalyService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    private record Exp(Long id, String number, String category, String description, LocalDate date, BigDecimal amount) {
    }

    private record Je(Long id, String number, LocalDate date, String memo, BigDecimal total, String createdBy) {
    }

    public AnomalyReport scan(int days) {
        LocalDate since = LocalDate.now().minusDays(days);
        List<Exp> expenses = jdbc.sql("SELECT id, number, category, description, expense_date, amount FROM expenses WHERE expense_date >= current_date - 365 ORDER BY expense_date")
                .query((rs, n) -> new Exp(rs.getLong(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getDate(5).toLocalDate(), rs.getBigDecimal(6))).list();
        List<Je> manual = jdbc.sql("SELECT id, number, entry_date, memo, total, created_by FROM journal_entries WHERE source_type = 'MANUAL' AND entry_date >= current_date - 365")
                .query((rs, n) -> new Je(rs.getLong(1), rs.getString(2), rs.getDate(3).toLocalDate(), rs.getString(4), rs.getBigDecimal(5), rs.getString(6))).list();

        List<Anomaly> found = new ArrayList<>();
        Map<String, DoubleSummaryStatistics> stats = expenses.stream()
                .collect(Collectors.groupingBy(Exp::category, Collectors.summarizingDouble(e -> e.amount().doubleValue())));
        Map<String, Double> stdDev = expenses.stream().collect(Collectors.groupingBy(Exp::category,
                Collectors.collectingAndThen(Collectors.toList(), list -> {
                    double mean = list.stream().mapToDouble(e -> e.amount().doubleValue()).average().orElse(0);
                    return Math.sqrt(list.stream().mapToDouble(e -> Math.pow(e.amount().doubleValue() - mean, 2)).average().orElse(0));
                })));
        for (Exp e : expenses) {
            if (e.date().isBefore(since)) {
                continue;
            }
            DoubleSummaryStatistics st = stats.get(e.category());
            double sd = stdDev.get(e.category());
            if (st.getCount() >= 5 && sd > 0) {
                double z = (e.amount().doubleValue() - st.getAverage()) / sd;
                if (z >= Z_THRESHOLD) {
                    found.add(new Anomaly("EXPENSE_OUTLIER", z >= 4 ? Severity.HIGH : Severity.MEDIUM, e.number(), "/accounting/expenses",
                            e.date(), e.amount(), "Unusually large %s expense".formatted(e.category().toLowerCase().replace('_', ' ')),
                            "%s is %.1f standard deviations above the 12-month average of %.2f for this category (\"%s\")."
                                    .formatted(e.amount(), z, st.getAverage(), e.description()), z));
                }
            }
        }
        for (int i = 0; i < expenses.size(); i++) {
            Exp a = expenses.get(i);
            for (int j = i + 1; j < expenses.size(); j++) {
                Exp b = expenses.get(j);
                if (ChronoUnit.DAYS.between(a.date(), b.date()) > 3) {
                    break;
                }
                if (!b.date().isBefore(since) && a.category().equals(b.category()) && a.amount().compareTo(b.amount()) == 0) {
                    found.add(new Anomaly("POSSIBLE_DUPLICATE", Severity.HIGH, b.number(), "/accounting/expenses", b.date(), b.amount(),
                            "Possible duplicate payment",
                            "%s and %s have the same category and amount (%s) within %d days.".formatted(a.number(), b.number(), b.amount(),
                                    ChronoUnit.DAYS.between(a.date(), b.date())), 5));
                }
            }
        }
        double manualAvg = manual.stream().mapToDouble(m -> m.total().doubleValue()).average().orElse(0);
        for (Je m : manual) {
            if (m.date().isBefore(since)) {
                continue;
            }
            DayOfWeek dow = m.date().getDayOfWeek();
            if (dow == DayOfWeek.SATURDAY || dow == DayOfWeek.SUNDAY) {
                found.add(new Anomaly("WEEKEND_POSTING", Severity.LOW, m.number(), "/accounting/journal/" + m.id(), m.date(), m.total(),
                        "Manual entry dated on a weekend", "%s (\"%s\") by %s is dated %s.".formatted(m.number(), m.memo(), m.createdBy(), dow), 1));
            }
            if (manual.size() >= 3 && m.total().doubleValue() > manualAvg * 3) {
                found.add(new Anomaly("LARGE_MANUAL_ENTRY", Severity.MEDIUM, m.number(), "/accounting/journal/" + m.id(), m.date(), m.total(),
                        "Large manual journal entry", "%s is %.1f× the average manual entry (%.2f). Manual entries bypass document controls."
                                .formatted(m.total(), m.total().doubleValue() / manualAvg, manualAvg), 3));
            }
            if (m.total().compareTo(BigDecimal.valueOf(10_000)) >= 0 && m.total().remainder(BigDecimal.valueOf(10_000)).signum() == 0) {
                found.add(new Anomaly("ROUND_AMOUNT", Severity.LOW, m.number(), "/accounting/journal/" + m.id(), m.date(), m.total(),
                        "Round-number manual entry", "Large round amounts in manual entries are a common audit red flag.", 1));
            }
        }
        found.sort(Comparator.comparing(Anomaly::severity).thenComparing(Anomaly::score, Comparator.reverseOrder()));
        return new AnomalyReport(found, expenses.size(), manual.size());
    }
}
