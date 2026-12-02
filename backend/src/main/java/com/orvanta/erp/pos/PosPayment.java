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
@Table(name = "pos_payments")
public class PosPayment {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sale_id")
    private PosSale sale;
    @Enumerated(EnumType.STRING)
    private com.orvanta.erp.accounting.PaymentMethod method;
    /** Amount applied to the sale (cash: tendered minus change). */
    private BigDecimal amount;
    private BigDecimal tendered;
    private String reference;
}
