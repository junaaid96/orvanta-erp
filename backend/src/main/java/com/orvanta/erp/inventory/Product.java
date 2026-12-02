package com.orvanta.erp.inventory;

import com.orvanta.erp.common.Auditable;
import com.orvanta.erp.partners.Supplier;
import jakarta.persistence.*;
import java.math.BigDecimal;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "products")
public class Product extends Auditable {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String sku;
    private String barcode;
    private String name;
    private String description;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "category_id")
    private Category category;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "preferred_supplier_id")
    private Supplier preferredSupplier;
    private String unit = "pcs";
    private BigDecimal costPrice = BigDecimal.ZERO;
    private BigDecimal salePrice = BigDecimal.ZERO;
    private BigDecimal taxRate = BigDecimal.ZERO;
    private int reorderLevel;
    private int reorderQty;
    private boolean active = true;
    @Version
    private long version;
}
