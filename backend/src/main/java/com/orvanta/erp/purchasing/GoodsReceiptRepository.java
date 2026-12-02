package com.orvanta.erp.purchasing;

import java.util.List;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface GoodsReceiptRepository extends JpaRepository<GoodsReceipt, Long> {
    @EntityGraph(attributePaths = {"lines", "lines.product"})
    @Query("select r from GoodsReceipt r where r.purchaseOrder.id = :poId order by r.id")
    List<GoodsReceipt> findByPurchaseOrder(Long poId);
}
