package com.orvanta.erp.ai;

import com.orvanta.erp.ai.ReportEngine.ReportResult;
import com.orvanta.erp.insights.AnomalyService;
import com.orvanta.erp.insights.InsightDtos.Anomaly;
import com.orvanta.erp.insights.InsightDtos.ReorderPlan;
import com.orvanta.erp.insights.InsightDtos.ReorderSuggestion;
import com.orvanta.erp.insights.ReorderService;
import com.orvanta.erp.purchasing.PurchasingDtos.PurchaseOrderView;
import com.orvanta.erp.purchasing.PurchasingService;
import com.orvanta.erp.sales.SalesDtos.InvoiceView;
import com.orvanta.erp.sales.SalesService;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.client.advisor.MessageChatMemoryAdvisor;
import org.springframework.ai.chat.memory.ChatMemory;
import com.orvanta.erp.settings.SettingsService;
import org.springframework.stereotype.Service;

/**
 * All AI use-cases. Every feature degrades gracefully: when no model is reachable a deterministic answer
 * (or a friendly "AI not configured" message) is returned instead of an error.
 */
@Service
public class AiService {
    private static final Logger log = LoggerFactory.getLogger(AiService.class);
    private final AiGateway gateway;
    private final ErpTools tools;
    private final ChatMemory memory;
    private final ReportEngine reports;
    private final RuleBasedReportParser rules;
    private final SalesService sales;
    private final PurchasingService purchasing;
    private final ReorderService reorder;
    private final AnomalyService anomalies;
    private final SettingsService settings;

    public AiService(AiGateway gateway, ErpTools tools, ChatMemory memory, ReportEngine reports, RuleBasedReportParser rules,
                     SalesService sales, PurchasingService purchasing, ReorderService reorder, AnomalyService anomalies,
                     SettingsService settings) {
        this.gateway = gateway;
        this.tools = tools;
        this.memory = memory;
        this.reports = reports;
        this.rules = rules;
        this.sales = sales;
        this.purchasing = purchasing;
        this.reorder = reorder;
        this.anomalies = anomalies;
        this.settings = settings;
    }

    public record ChatReply(String conversationId, String reply, boolean aiAvailable, String provider, String model) {
    }

    public record AiText(String text, boolean aiGenerated, String provider) {
    }

    private String systemPrompt() {
        return """
                You are Orvanta Copilot, the AI assistant inside the Orvanta ERP of %s. Today is %s and amounts are in %s.
                Always use the provided tools to look up live data before answering questions about stock, sales, customers,
                invoices, purchases, expenses or finances. Never invent numbers. Answer concisely in Markdown, use short tables
                or bullet lists for multiple items, and suggest one practical next step when useful. You are read-only:
                if the user asks you to change data, explain which screen in Orvanta to use instead.
                """.formatted(companyName(), LocalDate.now(), currency());
    }

    public ChatReply chat(String conversationId, String message) {
        String id = conversationId == null || conversationId.isBlank() ? UUID.randomUUID().toString() : conversationId;
        AiGateway.Status status = gateway.status();
        Optional<ChatClient.Builder> client = gateway.client();
        if (client.isEmpty()) {
            return new ChatReply(id, "**AI is not configured.** " + status.message()
                    + "\n\nEverything else in Orvanta works without AI. Tip: the *Report builder* still understands plain-English questions using built-in rules.",
                    false, status.provider(), status.model());
        }
        try {
            String answer = client.get().build().prompt()
                    .system(systemPrompt())
                    .user(message)
                    .tools(tools)
                    .advisors(MessageChatMemoryAdvisor.builder(memory).build())
                    .advisors(a -> a.param(ChatMemory.CONVERSATION_ID, id))
                    .call()
                    .content();
            return new ChatReply(id, answer, true, status.provider(), status.model());
        } catch (Exception e) {
            log.warn("AI chat failed: {}", e.getMessage());
            return new ChatReply(id, "The AI model could not answer right now (" + e.getClass().getSimpleName()
                    + "). Please try again in a moment.", false, status.provider(), status.model());
        }
    }

    /** Natural-language report builder: question → structured spec (LLM or rules) → safe query → table/chart. */
    public ReportResult buildReport(String question) {
        Optional<ChatClient.Builder> client = gateway.client();
        if (client.isPresent()) {
            try {
                ReportSpec spec = client.get().build().prompt()
                        .system("""
                                Convert the user's question about their ERP data into a report specification.
                                Datasets: RECEIVABLES (unpaid/overdue invoices), SALES (delivered sales), EXPENSES (operating expenses),
                                INVENTORY (current stock value), PURCHASES (purchase orders). Pick the closest groupBy listed for the dataset.
                                Use chart LINE for trends over months, PIE for shares, BAR otherwise.""")
                        .user(question)
                        .call()
                        .entity(ReportSpec.class);
                if (spec != null && spec.dataset() != null) {
                    return reports.run(spec, "ai");
                }
            } catch (Exception e) {
                log.info("AI report interpretation failed, using rules: {}", e.getMessage());
            }
        }
        return reports.run(rules.parse(question), "rules");
    }

    private AiText generate(String instruction, String facts, String fallback) {
        Optional<ChatClient.Builder> client = gateway.client();
        String provider = gateway.status().provider();
        if (client.isEmpty()) {
            return new AiText(fallback, false, provider);
        }
        try {
            String text = client.get().build().prompt().system(instruction).user(facts).call().content();
            return new AiText(text, true, provider);
        } catch (Exception e) {
            log.warn("AI generation failed: {}", e.getMessage());
            return new AiText(fallback, false, provider);
        }
    }

    public AiText summarizeInvoice(Long id) {
        InvoiceView v = sales.invoiceView(id);
        var i = v.invoice();
        String lines = v.lines().stream().map(l -> "- %s × %d @ %s = %s".formatted(l.productName(), l.quantity(), l.unitPrice(), l.lineTotal()))
                .collect(Collectors.joining("\n"));
        String facts = """
                Invoice %s for %s (order %s). Issued %s, due %s. Status %s%s.
                Total %s %s, paid %s, credited %s, balance %s. Payments: %d. Returns: %d.
                Lines:
                %s""".formatted(i.number(), i.customerName(), i.salesOrderNumber(), i.issueDate(), i.dueDate(), i.status(),
                i.overdue() ? " (overdue " + i.daysOverdue() + " days)" : "", currency(), i.total(), i.amountPaid(), i.amountCredited(),
                i.balance(), v.payments().size(), v.returns().size(), lines);
        String fallback = "%s billed %s %s to %s for %d line(s). %s %s %s remains%s.".formatted(i.number(), currency(), i.total(),
                i.customerName(), v.lines().size(), i.balance().signum() > 0 ? "A balance of" : "Fully settled;", currency(),
                i.balance().max(java.math.BigDecimal.ZERO), i.overdue() ? ", now " + i.daysOverdue() + " days overdue — consider a reminder" : "");
        return generate("You are a finance assistant. Summarise this invoice for a busy manager in 2-4 sentences: what was sold, payment status, risk and a recommended next action.",
                facts, fallback);
    }

    public AiText summarizePurchaseOrder(Long id) {
        PurchaseOrderView v = purchasing.view(purchasing.find(id));
        var o = v.order();
        String lines = v.lines().stream().map(l -> "- %s: ordered %d, received %d @ %s".formatted(l.productName(), l.quantity(), l.receivedQty(), l.unitCost()))
                .collect(Collectors.joining("\n"));
        String facts = """
                Purchase order %s to %s, status %s, ordered %s, expected %s. Total %s %s, received value %s, paid %s, payable %s.
                Requires approval: %s, approved by %s. Receipts: %d.
                Lines:
                %s""".formatted(o.number(), o.supplierName(), o.status(), o.orderDate(), o.expectedDate(), currency(), o.total(),
                o.receivedValue(), o.amountPaid(), o.payable(), o.requiresApproval(), v.approvedBy(), v.receipts().size(), lines);
        int ordered = v.lines().stream().mapToInt(l -> l.quantity()).sum();
        int received = v.lines().stream().mapToInt(l -> l.receivedQty()).sum();
        String fallback = "%s with %s is %s: %d of %d units received, %s %s still payable.".formatted(o.number(), o.supplierName(),
                o.status().name().toLowerCase().replace('_', ' '), received, ordered, currency(), o.payable());
        return generate("You are a procurement assistant. Summarise this purchase order in 2-4 sentences: status, what is outstanding (goods and money), any delay risk versus the expected date (today is "
                + LocalDate.now() + ") and the next action.", facts, fallback);
    }

    public AiText reorderAdvice() {
        ReorderPlan plan = reorder.plan(false);
        if (plan.suggestions().isEmpty()) {
            return new AiText("All products are above their reorder points. No purchasing needed right now.", false, gateway.status().provider());
        }
        String facts = plan.suggestions().stream().limit(20).map(this::describe).collect(Collectors.joining("\n"));
        long critical = plan.suggestions().stream().filter(s -> s.urgency().name().equals("CRITICAL")).count();
        String fallback = "%d product(s) need reordering (%d critical). Estimated spend %s %s. Start with the critical items and group lines by supplier into purchase orders."
                .formatted(plan.suggestions().size(), critical, currency(), plan.totalEstimatedCost());
        return generate("You are a supply-chain planner. Write a short purchasing plan (max 6 bullets) from these reorder suggestions: prioritise by urgency, group by supplier, and flag risks.",
                facts, fallback);
    }

    private String describe(ReorderSuggestion s) {
        return "- %s (%s): on hand %d, incoming %d, demand %.2f/day, lead %d d, cover %s d, suggest %d from %s, urgency %s"
                .formatted(s.name(), s.sku(), s.onHand(), s.incoming(), s.avgDailyDemand(), s.leadTimeDays(),
                        s.daysOfCover() == null ? "n/a" : s.daysOfCover(), s.suggestedQty(), s.supplierName(), s.urgency());
    }

    public AiText explainAnomalies() {
        var report = anomalies.scan(90);
        if (report.anomalies().isEmpty()) {
            return new AiText("No anomalies found in the last 90 days.", false, gateway.status().provider());
        }
        String facts = report.anomalies().stream().limit(15).map(Anomaly::reason).map(r -> "- " + r).collect(Collectors.joining("\n"));
        String fallback = "%d potential issue(s) found. Review high-severity items first (duplicates and large outliers), confirm them with supporting documents and record the outcome."
                .formatted(report.anomalies().size());
        return generate("You are an internal auditor. Explain these detected anomalies in plain language, rank what to investigate first and suggest controls. Max 6 bullets.",
                facts, fallback);
    }

    private String companyName() {
        return settings.company().getName();
    }

    private String currency() {
        return settings.company().getBaseCurrency();
    }
}
