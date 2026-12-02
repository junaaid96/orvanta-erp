package com.orvanta.erp.sales;

import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface CustomerPaymentRepository extends JpaRepository<CustomerPayment, Long> {
    List<CustomerPayment> findByInvoiceIdOrderByIdAsc(Long invoiceId);

    @EntityGraph(attributePaths = {"customer", "invoice"})
    @Query("select p from CustomerPayment p where (:q = '' or lower(p.number) like concat('%', :q, '%') or lower(p.customer.name) like concat('%', :q, '%') or lower(p.invoice.number) like concat('%', :q, '%'))")
    Page<CustomerPayment> search(String q, Pageable pageable);
}
