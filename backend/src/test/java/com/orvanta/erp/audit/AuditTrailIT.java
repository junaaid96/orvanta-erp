package com.orvanta.erp.audit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.orvanta.erp.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;

class AuditTrailIT extends IntegrationTest {
    @Autowired AuditService audit;
    @Autowired JdbcClient jdbc;

    @Test
    void chainIsVerifiableAndTablesAreAppendOnly() {
        audit.record("tester", "CREATED", "Thing", 1, "first");
        audit.record("tester", "UPDATED", "Thing", 1, "second");
        AuditService.ChainVerification v = audit.verify();
        assertThat(v.valid()).isTrue();
        assertThat(v.checked()).isGreaterThanOrEqualTo(2);
        assertThat(audit.timeline("Thing", "1")).extracting(AuditService.AuditEntry::summary).containsSubsequence("first", "second");

        assertThatThrownBy(() -> jdbc.sql("UPDATE audit_logs SET summary = 'tampered'").update())
                .hasMessageContaining("append-only");
        assertThatThrownBy(() -> jdbc.sql("DELETE FROM audit_logs").update())
                .hasMessageContaining("append-only");
    }
}
