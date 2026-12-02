package com.orvanta.erp.ai;

import com.orvanta.erp.ai.AiService.AiText;
import com.orvanta.erp.ai.AiService.ChatReply;
import com.orvanta.erp.ai.ReportEngine.ReportResult;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@Tag(name = "AI (Spring AI)")
@RestController
@RequestMapping("/api/ai")
public class AiController {
    private final AiService ai;
    private final AiGateway gateway;

    public AiController(AiService ai, AiGateway gateway) {
        this.ai = ai;
        this.gateway = gateway;
    }

    public record ChatRequest(String conversationId, @NotBlank @Size(max = 2000) String message) {
    }

    public record ReportRequest(@NotBlank @Size(max = 500) String question) {
    }

    @GetMapping("/status")
    public AiGateway.Status status() {
        return gateway.status();
    }

    @Operation(summary = "ERP assistant chat with tool calling over live data")
    @PostMapping("/chat")
    public ChatReply chat(@Valid @RequestBody ChatRequest req) {
        return ai.chat(req.conversationId(), req.message());
    }

    @Operation(summary = "Natural-language report builder, e.g. 'unpaid invoices over 30 days by customer'")
    @PostMapping("/reports")
    public ReportResult report(@Valid @RequestBody ReportRequest req) {
        return ai.buildReport(req.question());
    }

    @GetMapping("/invoices/{id}/summary")
    public AiText invoiceSummary(@PathVariable Long id) {
        return ai.summarizeInvoice(id);
    }

    @GetMapping("/purchase-orders/{id}/summary")
    public AiText poSummary(@PathVariable Long id) {
        return ai.summarizePurchaseOrder(id);
    }

    @GetMapping("/reorder-advice")
    public AiText reorderAdvice() {
        return ai.reorderAdvice();
    }

    @GetMapping("/anomalies/explain")
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER','ACCOUNTANT')")
    public AiText explainAnomalies() {
        return ai.explainAnomalies();
    }
}
