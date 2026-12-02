package com.orvanta.erp.audit;

import com.orvanta.erp.common.CurrentUser;
import com.orvanta.erp.common.PageResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Tamper-evident audit trail. Each row stores the SHA-256 of its content chained with the previous row's hash,
 * and a database trigger forbids UPDATE/DELETE, so the history is append-only and verifiable.
 */
@Service
public class AuditService {
    static final String GENESIS = "0".repeat(64);
    private final JdbcClient jdbc;

    public AuditService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public record AuditEntry(Long id, String actor, String action, String entityType, String entityId, String summary,
                             Instant createdAt, String hash) {
    }

    public record ChainVerification(boolean valid, long checked, Long brokenAtId, String lastHash) {
    }

    @Transactional
    public void record(String action, String entityType, Object entityId, String summary) {
        record(CurrentUser.username(), action, entityType, entityId, summary);
    }

    @Transactional
    public void record(String actor, String action, String entityType, Object entityId, String summary) {
        jdbc.sql("SELECT pg_advisory_xact_lock(7311)").query(Object.class).optional();
        String prev = jdbc.sql("SELECT hash FROM audit_logs ORDER BY id DESC LIMIT 1").query(String.class).optional().orElse(GENESIS);
        Instant now = Instant.now().truncatedTo(ChronoUnit.MICROS);
        String id = entityId == null ? null : String.valueOf(entityId);
        String text = summary.length() > 500 ? summary.substring(0, 497) + "..." : summary;
        String hash = hash(prev, actor, action, entityType, id, text, now);
        jdbc.sql("""
                INSERT INTO audit_logs(actor, action, entity_type, entity_id, summary, created_at, prev_hash, hash)
                VALUES (:actor, :action, :type, :id, :summary, :at, :prev, :hash)
                """)
                .params(Map.of("actor", actor, "action", action, "type", entityType, "summary", text,
                        "at", Timestamp.from(now), "prev", prev, "hash", hash))
                .param("id", id)
                .update();
    }

    @Transactional(readOnly = true)
    public PageResponse<AuditEntry> search(String q, String entityType, int page, int size) {
        String where = " WHERE (:q = '' OR lower(summary) LIKE :like OR lower(actor) LIKE :like OR lower(action) LIKE :like)"
                + " AND (:type = '' OR entity_type = :type)";
        String query = q == null ? "" : q.trim().toLowerCase();
        String type = entityType == null ? "" : entityType;
        long total = jdbc.sql("SELECT count(*) FROM audit_logs" + where)
                .param("q", query).param("like", "%" + query + "%").param("type", type).query(Long.class).single();
        List<AuditEntry> rows = jdbc.sql("SELECT * FROM audit_logs" + where + " ORDER BY id DESC LIMIT :size OFFSET :offset")
                .param("q", query).param("like", "%" + query + "%").param("type", type)
                .param("size", size).param("offset", (long) page * size)
                .query((rs, n) -> new AuditEntry(rs.getLong("id"), rs.getString("actor"), rs.getString("action"),
                        rs.getString("entity_type"), rs.getString("entity_id"), rs.getString("summary"),
                        rs.getTimestamp("created_at").toInstant(), rs.getString("hash")))
                .list();
        return new PageResponse<>(rows, page, size, total, (int) Math.ceil(total / (double) size));
    }

    @Transactional(readOnly = true)
    public List<AuditEntry> timeline(String entityType, String entityId) {
        return jdbc.sql("SELECT * FROM audit_logs WHERE entity_type = :t AND entity_id = :id ORDER BY id")
                .param("t", entityType).param("id", entityId)
                .query((rs, n) -> new AuditEntry(rs.getLong("id"), rs.getString("actor"), rs.getString("action"),
                        rs.getString("entity_type"), rs.getString("entity_id"), rs.getString("summary"),
                        rs.getTimestamp("created_at").toInstant(), rs.getString("hash")))
                .list();
    }

    @Transactional(readOnly = true)
    public ChainVerification verify() {
        AtomicReference<String> prev = new AtomicReference<>(GENESIS);
        AtomicLong checked = new AtomicLong();
        AtomicReference<Long> broken = new AtomicReference<>();
        jdbc.sql("SELECT * FROM audit_logs ORDER BY id").query(rs -> {
            if (broken.get() != null) {
                return;
            }
            String expected = hash(prev.get(), rs.getString("actor"), rs.getString("action"), rs.getString("entity_type"),
                    rs.getString("entity_id"), rs.getString("summary"), rs.getTimestamp("created_at").toInstant());
            if (!rs.getString("prev_hash").equals(prev.get()) || !rs.getString("hash").equals(expected)) {
                broken.set(rs.getLong("id"));
                return;
            }
            prev.set(rs.getString("hash"));
            checked.incrementAndGet();
        });
        return new ChainVerification(broken.get() == null, checked.get(), broken.get(), prev.get());
    }

    static String hash(String prev, String actor, String action, String type, String id, String summary, Instant at) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            String payload = String.join("|", prev, actor, action, type, id == null ? "" : id, summary,
                    at.truncatedTo(ChronoUnit.MICROS).toString());
            return HexFormat.of().formatHex(md.digest(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
