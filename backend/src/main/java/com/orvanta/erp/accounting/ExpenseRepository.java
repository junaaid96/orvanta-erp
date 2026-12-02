package com.orvanta.erp.accounting;

import java.time.LocalDate;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ExpenseRepository extends JpaRepository<Expense, Long> {
    @EntityGraph(attributePaths = {"supplier", "project"})
    @Query("""
            select e from Expense e
            where (:q = '' or lower(e.description) like concat('%', :q, '%') or lower(e.number) like concat('%', :q, '%'))
              and (:category is null or e.category = :category)
              and e.expenseDate between :from and :to
            """)
    Page<Expense> search(String q, ExpenseCategory category, LocalDate from, LocalDate to, Pageable pageable);
}
