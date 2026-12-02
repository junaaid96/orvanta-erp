package com.orvanta.erp.insights;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public final class InsightDtos {
    private InsightDtos() {
    }

    public enum Urgency { CRITICAL, HIGH, MEDIUM, OK }

    public record ReorderSuggestion(Long productId, String sku, String name, String unit, Long supplierId, String supplierName,
                                    int onHand, int incoming, double avgDailyDemand, int leadTimeDays, int safetyStock,
                                    int reorderPoint, Double daysOfCover, int suggestedQty, BigDecimal unitCost,
                                    BigDecimal estimatedCost, Urgency urgency, String rationale) {
    }

    public record ReorderPlan(List<ReorderSuggestion> suggestions, BigDecimal totalEstimatedCost, int lookbackDays) {
    }

    public record CashFlowWeek(int week, LocalDate weekStart, LocalDate weekEnd, BigDecimal opening, BigDecimal expectedInflows,
                               BigDecimal supplierPayments, BigDecimal operatingExpenses, BigDecimal closing) {
    }

    public record CashFlowForecast(BigDecimal startingCash, BigDecimal avgWeeklyExpenses, BigDecimal collectionRate,
                                   List<CashFlowWeek> weeks, BigDecimal lowestBalance, LocalDate lowestWeek, boolean shortfallRisk,
                                   List<String> assumptions) {
    }

    public enum Severity { HIGH, MEDIUM, LOW }

    public record Anomaly(String kind, Severity severity, String reference, String link, LocalDate date, BigDecimal amount,
                          String title, String reason, double score) {
    }

    public record AnomalyReport(List<Anomaly> anomalies, int expensesScanned, int journalEntriesScanned) {
    }
}
