package com.orvanta.erp.inventory;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "stock_movements")
public class StockMovement {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id")
    private Product product;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "warehouse_id")
    private Warehouse warehouse;
    @Enumerated(EnumType.STRING)
    private MovementType type;
    /** Signed quantity: positive = into stock, negative = out of stock. */
    private int quantity;
    private BigDecimal unitCost = BigDecimal.ZERO;
    private String referenceType;
    private String referenceNo;
    private String note;
    private LocalDate movementDate;
    private String createdBy;
    private Instant createdAt = Instant.now();
}
