package com.orvanta.erp.audit;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import org.junit.jupiter.api.Test;

class AuditHashTest {
    @Test
    void hashIsDeterministicAndChained() {
        Instant at = Instant.parse("2026-01-01T10:00:00.123456Z");
        String a = AuditService.hash(AuditService.GENESIS, "u", "CREATED", "Product", "1", "x", at);
        assertThat(a).hasSize(64).isEqualTo(AuditService.hash(AuditService.GENESIS, "u", "CREATED", "Product", "1", "x", at));
        assertThat(AuditService.hash(a, "u", "CREATED", "Product", "1", "x", at)).isNotEqualTo(a);
        assertThat(AuditService.hash(AuditService.GENESIS, "u", "CREATED", "Product", "1", "y", at)).isNotEqualTo(a);
    }
}
