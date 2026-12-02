package com.orvanta.erp.inventory;

import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ProductRepository extends JpaRepository<Product, Long> {
    @Query("""
            select p from Product p
            where (:q = '' or lower(p.name) like concat('%', :q, '%') or lower(p.sku) like concat('%', :q, '%')
                   or lower(coalesce(p.barcode, '')) like concat('%', :q, '%'))
              and (:categoryId is null or p.category.id = :categoryId)
              and (:activeOnly = false or p.active = true)
              and (:lowOnly = false or
                   (select coalesce(sum(s.quantity), 0) from StockLevel s where s.product = p) <= p.reorderLevel)
            """)
    Page<Product> search(String q, Long categoryId, boolean activeOnly, boolean lowOnly, Pageable pageable);

    Optional<Product> findBySkuIgnoreCase(String sku);

    Optional<Product> findByBarcode(String barcode);

    boolean existsBySkuIgnoreCase(String sku);
}
