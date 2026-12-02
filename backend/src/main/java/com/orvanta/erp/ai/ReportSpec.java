package com.orvanta.erp.ai;

import com.fasterxml.jackson.annotation.JsonPropertyDescription;

/**
 * A safe, structured description of a report. The LLM (or the rule-based fallback) produces this spec; only the
 * {@link ReportEngine} turns it into SQL, using whitelisted fragments. The model never writes SQL.
 */
public record ReportSpec(
        @JsonPropertyDescription("One of: RECEIVABLES, SALES, EXPENSES, INVENTORY, PURCHASES") Dataset dataset,
        @JsonPropertyDescription("Dimension to group by. RECEIVABLES: customer, aging, region. SALES: product, category, customer, month, region. EXPENSES: category, month, supplier. INVENTORY: product, category, warehouse. PURCHASES: supplier, month, status") String groupBy,
        @JsonPropertyDescription("Only for RECEIVABLES: minimum days overdue, 0 for all unpaid") Integer minDaysOverdue,
        @JsonPropertyDescription("Look-back window in days for SALES, EXPENSES, PURCHASES (e.g. 30, 90, 365)") Integer lastDays,
        @JsonPropertyDescription("Maximum number of rows, e.g. 10") Integer limit,
        @JsonPropertyDescription("BAR, PIE, LINE or TABLE") Chart chart,
        @JsonPropertyDescription("Short human title for the report") String title) {

    public enum Dataset { RECEIVABLES, SALES, EXPENSES, INVENTORY, PURCHASES }

    public enum Chart { BAR, PIE, LINE, TABLE }
}
