package com.orvanta.erp.sales;

import java.time.LocalDate;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface SalesOrderRepository extends JpaRepository<SalesOrder, Long> {
    @EntityGraph(attributePaths = {"customer", "warehouse"})
    @Query("""
            select o from SalesOrder o
            where (:q = '' or lower(o.number) like concat('%', :q, '%') or lower(o.customer.name) like concat('%', :q, '%'))
              and (:status is null or o.status = :status)
              and (:customerId is null or o.customer.id = :customerId)
              and o.orderDate between :from and :to
            """)
    Page<SalesOrder> search(String q, SalesOrderStatus status, Long customerId, LocalDate from, LocalDate to, Pageable pageable);

    @EntityGraph(attributePaths = {"customer", "warehouse", "lines", "lines.product"})
    @Query("select o from SalesOrder o where o.id = :id")
    Optional<SalesOrder> findDetailed(Long id);
}
