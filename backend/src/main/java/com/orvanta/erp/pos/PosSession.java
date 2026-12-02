package com.orvanta.erp.pos;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;

/** A cashier shift on one register: opened with a float, closed with a counted drawer (Z report). */
@Getter
@Setter
@Entity
@Table(name = "pos_sessions")
public class PosSession {
    public enum Status { OPEN, CLOSED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String number;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "register_id")
    private PosRegister register;
    private String cashier;
    private String cashierName;
    @Enumerated(EnumType.STRING)
    private Status status = Status.OPEN;
    private Instant openedAt;
    private Instant closedAt;
    private BigDecimal openingFloat = BigDecimal.ZERO;
    private BigDecimal countedCash;
    private BigDecimal expectedCash;
    private BigDecimal overShort;
    private String closingNote;
    @Version
    private long version;
}
