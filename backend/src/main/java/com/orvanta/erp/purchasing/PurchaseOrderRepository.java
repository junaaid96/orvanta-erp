package com.orvanta.erp.purchasing;

import java.time.LocalDate;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface PurchaseOrderRepository extends JpaRepository<PurchaseOrder, Long> {
    @EntityGraph(attributePaths = {"supplier", "warehouse"})
    @Query("""
            select o from PurchaseOrder o
            where (:q = '' or lower(o.number) like concat('%', :q, '%') or lower(o.supplier.name) like concat('%', :q, '%'))
              and (:status is null or o.status = :status)
              and (:supplierId is null or o.supplier.id = :supplierId)
              and o.orderDate between :from and :to
            """)
    Page<PurchaseOrder> search(String q, PurchaseOrderStatus status, Long supplierId, LocalDate from, LocalDate to, Pageable pageable);

    @EntityGraph(attributePaths = {"supplier", "warehouse", "lines", "lines.product"})
    @Query("select o from PurchaseOrder o where o.id = :id")
    Optional<PurchaseOrder> findDetailed(Long id);

    long countByStatus(PurchaseOrderStatus status);
}
