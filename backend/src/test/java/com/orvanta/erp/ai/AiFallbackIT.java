package com.orvanta.erp.ai;

import static org.assertj.core.api.Assertions.assertThat;

import com.orvanta.erp.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.test.context.support.WithMockUser;

/** With no model reachable the app must keep working and degrade gracefully. */
@WithMockUser(roles = "ADMIN")
class AiFallbackIT extends IntegrationTest {
    @Autowired AiService ai;
    @Autowired AiGateway gateway;

    @Test
    void featuresDegradeGracefullyWithoutAModel() {
        assertThat(gateway.status().available()).isFalse();
        AiService.ChatReply reply = ai.chat(null, "How much stock do we have?");
        assertThat(reply.aiAvailable()).isFalse();
        assertThat(reply.reply()).contains("AI is not configured");
        assertThat(reply.conversationId()).isNotBlank();

        ReportEngine.ReportResult report = ai.buildReport("expenses by category last 3 months as pie");
        assertThat(report.interpretedBy()).isEqualTo("rules");
        assertThat(report.spec().dataset()).isEqualTo(ReportSpec.Dataset.EXPENSES);
        assertThat(report.spec().chart()).isEqualTo(ReportSpec.Chart.PIE);
        assertThat(report.spec().lastDays()).isEqualTo(90);
    }
}
