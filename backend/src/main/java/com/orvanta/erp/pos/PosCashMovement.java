package com.orvanta.erp.pos;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;

/** Cash paid into or taken out of the drawer during a session (change top-up, petty cash, safe drop). */
@Getter
@Setter
@Entity
@Table(name = "pos_cash_movements")
public class PosCashMovement {
    public enum Type { IN, OUT }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "session_id")
    private PosSession session;
    @Enumerated(EnumType.STRING)
    private Type type;
    private BigDecimal amount;
    private String reason;
    private String createdBy;
    private Instant createdAt = Instant.now();
}
