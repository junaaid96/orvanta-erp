package com.orvanta.erp.partners;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface CustomerRepository extends JpaRepository<Customer, Long> {
    @Query("""
            select c from Customer c
            where (:q = '' or lower(c.name) like concat('%', :q, '%') or lower(c.code) like concat('%', :q, '%')
                   or lower(coalesce(c.city, '')) like concat('%', :q, '%') or lower(coalesce(c.email, '')) like concat('%', :q, '%'))
              and (:type is null or c.type = :type)
              and (:activeOnly = false or c.active = true)
            """)
    Page<Customer> search(String q, CustomerType type, boolean activeOnly, Pageable pageable);

    boolean existsByCodeIgnoreCase(String code);

    long count();
}
