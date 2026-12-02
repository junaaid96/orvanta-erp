package com.orvanta.erp.ai;

import com.orvanta.erp.ai.ReportSpec.Chart;
import com.orvanta.erp.ai.ReportSpec.Dataset;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/** Deterministic fallback that understands common report questions when no LLM is available. */
@Component
public class RuleBasedReportParser {
    private static final Pattern OVER_DAYS = Pattern.compile("(?:over|more than|older than|above|>)\\s*(\\d{1,4})\\s*days?");
    private static final Pattern LAST = Pattern.compile("(?:last|past|previous)\\s*(\\d{1,4})?\\s*(day|week|month|year)s?");
    private static final Pattern TOP = Pattern.compile("top\\s*(\\d{1,2})");
    private static final Pattern MENTION = Pattern.compile("\\b(customer|product|category|supplier|warehouse|region)s?\\b");
    private static final Pattern BY = Pattern.compile("\\bby\\s+(customer|client|product|item|category|month|region|warehouse|supplier|vendor|status|aging|age)");

    public ReportSpec parse(String question) {
        String q = question.toLowerCase(Locale.ROOT);
        Dataset ds;
        if (q.matches(".*\\b(unpaid|overdue|receivable|owe|outstanding|aging|due)\\b.*")) {
            ds = Dataset.RECEIVABLES;
        } else if (q.matches(".*\\b(expense|expenses|spend|spent|cost of running|bills)\\b.*")) {
            ds = Dataset.EXPENSES;
        } else if (q.matches(".*\\b(stock|inventory|warehouse)\\b.*") && !q.contains("sold")) {
            ds = Dataset.INVENTORY;
        } else if (q.matches(".*\\b(purchase|purchases|supplier|suppliers|vendor|po|procurement)\\b.*")) {
            ds = Dataset.PURCHASES;
        } else {
            ds = Dataset.SALES;
        }
        String dim = null;
        Matcher by = BY.matcher(q);
        if (by.find()) {
            dim = switch (by.group(1)) {
                case "client" -> "customer";
                case "item" -> "product";
                case "vendor" -> "supplier";
                case "age" -> "aging";
                default -> by.group(1);
            };
        } else if (q.contains("trend") || q.contains("monthly") || q.contains("per month")) {
            dim = "month";
        } else {
            Matcher mention = MENTION.matcher(q);
            if (mention.find()) {
                dim = mention.group(1);
            }
        }
        Integer minDays = null;
        Matcher over = OVER_DAYS.matcher(q);
        if (over.find()) {
            minDays = Integer.parseInt(over.group(1));
        } else if (q.contains("overdue")) {
            minDays = 1;
        }
        Integer lastDays = null;
        Matcher last = LAST.matcher(q);
        if (last.find()) {
            int n = last.group(1) == null ? 1 : Integer.parseInt(last.group(1));
            lastDays = switch (last.group(2)) {
                case "week" -> n * 7;
                case "month" -> n * 30;
                case "year" -> n * 365;
                default -> n;
            };
        } else if (q.contains("this year") || q.contains("ytd")) {
            lastDays = java.time.LocalDate.now().getDayOfYear();
        }
        Integer limit = null;
        Matcher top = TOP.matcher(q);
        if (top.find()) {
            limit = Integer.parseInt(top.group(1));
        }
        Chart chart = q.contains("pie") || q.contains("share") || q.contains("breakdown") ? Chart.PIE
                : q.contains("table") || q.contains("list") ? Chart.TABLE
                : q.contains("line") || q.contains("trend") ? Chart.LINE : null;
        return new ReportSpec(ds, dim, minDays, lastDays, limit, chart, null);
    }
}
