package com.orvanta.erp.inventory;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface StockLevelRepository extends JpaRepository<StockLevel, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from StockLevel s where s.product.id = :productId and s.warehouse.id = :warehouseId")
    Optional<StockLevel> lockFor(Long productId, Long warehouseId);

    @Query("select s from StockLevel s join fetch s.warehouse where s.product.id = :productId order by s.warehouse.code")
    List<StockLevel> findByProduct(Long productId);

    @Query("select coalesce(sum(s.quantity), 0) from StockLevel s where s.product.id = :productId")
    int totalFor(Long productId);

    @Query("select coalesce(sum(s.quantity), 0) from StockLevel s where s.product.id = :productId and s.warehouse.id = :warehouseId")
    int availableIn(Long productId, Long warehouseId);
}
