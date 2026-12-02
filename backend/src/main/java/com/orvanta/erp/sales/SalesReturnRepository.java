package com.orvanta.erp.sales;

import java.util.List;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface SalesReturnRepository extends JpaRepository<SalesReturn, Long> {
    @EntityGraph(attributePaths = {"lines", "lines.product"})
    @Query("select r from SalesReturn r where r.invoice.id = :invoiceId order by r.id")
    List<SalesReturn> findByInvoice(Long invoiceId);
}
