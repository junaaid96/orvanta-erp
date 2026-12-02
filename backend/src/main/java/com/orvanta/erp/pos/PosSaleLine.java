package com.orvanta.erp.pos;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "pos_sale_lines")
public class PosSaleLine {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sale_id")
    private PosSale sale;
    private int lineNo;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "product_id")
    private com.orvanta.erp.inventory.Product product;
    private String sku;
    private String name;
    private int quantity;
    private BigDecimal unitPrice;
    private BigDecimal discountPct = BigDecimal.ZERO;
    private BigDecimal netAmount;
    private BigDecimal taxRate;
    private BigDecimal tax;
    private BigDecimal total;
    private BigDecimal unitCost;
    private int returnedQty;
}
