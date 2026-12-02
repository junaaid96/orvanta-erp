package com.orvanta.erp.sales;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface InvoiceRepository extends JpaRepository<Invoice, Long> {
    @EntityGraph(attributePaths = {"customer", "salesOrder"})
    @Query("""
            select i from Invoice i
            where (:q = '' or lower(i.number) like concat('%', :q, '%') or lower(i.customer.name) like concat('%', :q, '%'))
              and (:status is null or i.status = :status)
              and (:customerId is null or i.customer.id = :customerId)
              and (:overdueOnly = false or (i.dueDate < :today and i.status in (com.orvanta.erp.sales.InvoiceStatus.ISSUED, com.orvanta.erp.sales.InvoiceStatus.PARTIALLY_PAID)))
              and i.issueDate between :from and :to
            """)
    Page<Invoice> search(String q, InvoiceStatus status, Long customerId, boolean overdueOnly, LocalDate today,
                         LocalDate from, LocalDate to, Pageable pageable);

    Optional<Invoice> findBySalesOrderId(Long salesOrderId);

    @EntityGraph(attributePaths = {"customer"})
    @Query("select i from Invoice i where i.status in (com.orvanta.erp.sales.InvoiceStatus.ISSUED, com.orvanta.erp.sales.InvoiceStatus.PARTIALLY_PAID) and i.dueDate < :today order by i.dueDate")
    List<Invoice> overdue(LocalDate today);
}
