package com.orvanta.erp.ai;

import static org.assertj.core.api.Assertions.assertThat;

import com.orvanta.erp.ai.ReportSpec.Chart;
import com.orvanta.erp.ai.ReportSpec.Dataset;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class RuleBasedReportParserTest {
    private final RuleBasedReportParser parser = new RuleBasedReportParser();

    @ParameterizedTest
    @CsvSource(delimiter = '|', textBlock = """
            show unpaid invoices over 30 days by customer | RECEIVABLES | customer | 30
            overdue invoices by aging                     | RECEIVABLES | aging    | 1
            top 5 products by revenue last 2 months       | SALES       | product  |
            expenses by month                             | EXPENSES    | month    |
            inventory value by warehouse                  | INVENTORY   | warehouse |
            purchases by vendor last year                 | PURCHASES   | supplier |
            """)
    void understandsCommonQuestions(String question, Dataset dataset, String groupBy, Integer minDays) {
        ReportSpec spec = parser.parse(question);
        assertThat(spec.dataset()).isEqualTo(dataset);
        assertThat(spec.groupBy()).isEqualTo(groupBy);
        assertThat(spec.minDaysOverdue()).isEqualTo(minDays);
    }

    @ParameterizedTest
    @CsvSource({"sales trend per month,LINE", "expense breakdown as pie,PIE", "list of overdue invoices,TABLE"})
    void picksChartType(String question, Chart chart) {
        assertThat(parser.parse(question).chart()).isEqualTo(chart);
    }
}
