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
@Table(name = "pos_refunds")
public class PosRefund {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String number;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "sale_id")
    private PosSale sale;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "session_id")
    private PosSession session;
    private String cashier;
    private Instant refundedAt;
    @Enumerated(EnumType.STRING)
    private com.orvanta.erp.accounting.PaymentMethod method;
    private BigDecimal netAmount;
    private BigDecimal tax;
    private BigDecimal total;
    private BigDecimal cost;
    private String reason;
    @OneToMany(mappedBy = "refund", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<PosRefundLine> lines = new ArrayList<>();
}
