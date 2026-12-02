package com.orvanta.erp.pos;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;

/** A completed till receipt. Amounts are tax-exclusive line nets plus tax, after line, cart and loyalty discounts. */
@Getter
@Setter
@Entity
@Table(name = "pos_sales")
public class PosSale {
    public enum Status { COMPLETED, PARTIALLY_REFUNDED, REFUNDED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String number;
    private String clientRef;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "session_id")
    private PosSession session;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "register_id")
    private PosRegister register;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "customer_id")
    private com.orvanta.erp.partners.Customer customer;
    private String cashier;
    private Instant soldAt;
    @Enumerated(EnumType.STRING)
    private Status status = Status.COMPLETED;
    private BigDecimal gross;
    private BigDecimal lineDiscount;
    private BigDecimal cartDiscount;
    private BigDecimal loyaltyDiscount;
    private BigDecimal netAmount;
    private BigDecimal tax;
    private BigDecimal total;
    private BigDecimal tendered;
    @Column(name = "change_due")
    private BigDecimal change;
    private BigDecimal cost;
    private int pointsEarned;
    private int pointsRedeemed;
    private BigDecimal refundedTotal = BigDecimal.ZERO;
    private String note;
    @OneToMany(mappedBy = "sale", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("lineNo")
    private List<PosSaleLine> lines = new ArrayList<>();
    @OneToMany(mappedBy = "sale", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id")
    private List<PosPayment> payments = new ArrayList<>();
}
