package com.orvanta.erp.common;

import java.time.Year;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Generates gap-safe, human friendly document numbers such as SO-2026-00042. */
@Service
public class DocumentNumberService {

    private final JdbcClient jdbc;

    public DocumentNumberService(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public String next(String prefix) {
        Long value = jdbc.sql("""
                INSERT INTO document_sequences(prefix, next_value) VALUES (:p, 2)
                ON CONFLICT (prefix) DO UPDATE SET next_value = document_sequences.next_value + 1
                RETURNING next_value - 1
                """).param("p", prefix).query(Long.class).single();
        return "%s-%d-%05d".formatted(prefix, Year.now().getValue(), value);
    }
}
