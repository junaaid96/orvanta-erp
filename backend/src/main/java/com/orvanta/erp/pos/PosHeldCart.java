package com.orvanta.erp.pos;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;

/** A parked cart. The payload is the terminal's own cart JSON, so resuming restores it exactly. */
@Getter
@Setter
@Entity
@Table(name = "pos_held_carts")
public class PosHeldCart {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "register_id")
    private PosRegister register;
    private String cashier;
    private String label;
    private String customerName;
    private int itemCount;
    private BigDecimal total;
    private String payload;
    private Instant createdAt = Instant.now();
}
