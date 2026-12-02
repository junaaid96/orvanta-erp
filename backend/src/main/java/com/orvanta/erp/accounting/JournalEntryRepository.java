package com.orvanta.erp.accounting;

import java.time.LocalDate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface JournalEntryRepository extends JpaRepository<JournalEntry, Long> {
    @Query("""
            select j from JournalEntry j
            where (:q = '' or lower(j.memo) like concat('%', :q, '%') or lower(j.number) like concat('%', :q, '%')
                   or lower(coalesce(j.sourceRef, '')) like concat('%', :q, '%'))
              and (:source = '' or j.sourceType = :source)
              and j.entryDate between :from and :to
            """)
    Page<JournalEntry> search(String q, String source, LocalDate from, LocalDate to, Pageable pageable);

    @EntityGraph(attributePaths = {"lines", "lines.account"})
    @Query("select j from JournalEntry j where j.id = :id")
    java.util.Optional<JournalEntry> findWithLines(Long id);
}
