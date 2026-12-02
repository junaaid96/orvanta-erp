package com.orvanta.erp.partners;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface SupplierRepository extends JpaRepository<Supplier, Long> {
    @Query("""
            select s from Supplier s
            where (:q = '' or lower(s.name) like concat('%', :q, '%') or lower(s.code) like concat('%', :q, '%')
                   or lower(coalesce(s.city, '')) like concat('%', :q, '%'))
              and (:activeOnly = false or s.active = true)
            """)
    Page<Supplier> search(String q, boolean activeOnly, Pageable pageable);

    boolean existsByCodeIgnoreCase(String code);
}
