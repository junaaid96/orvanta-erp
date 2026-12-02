package com.orvanta.erp.purchasing;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SupplierPaymentRepository extends JpaRepository<SupplierPayment, Long> {
    List<SupplierPayment> findByPurchaseOrderIdOrderByIdAsc(Long purchaseOrderId);
}
