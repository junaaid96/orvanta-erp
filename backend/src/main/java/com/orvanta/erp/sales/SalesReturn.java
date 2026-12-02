package com.orvanta.erp.sales;

import com.orvanta.erp.inventory.Warehouse;
import com.orvanta.erp.partners.Customer;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "sales_returns")
public class SalesReturn {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String number;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "invoice_id")
    private Invoice invoice;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "customer_id")
    private Customer customer;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "warehouse_id")
    private Warehouse warehouse;
    private LocalDate returnDate;
    private String reason;
    private BigDecimal subtotal;
    private BigDecimal tax;
    private BigDecimal total;
    private String createdBy;
    private Instant createdAt = Instant.now();
    @OneToMany(mappedBy = "salesReturn", cascade = CascadeType.ALL)
    private List<SalesReturnLine> lines = new ArrayList<>();
}
