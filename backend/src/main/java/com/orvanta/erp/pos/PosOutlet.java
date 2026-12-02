package com.orvanta.erp.pos;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;

/** A shop front. Each outlet sells from exactly one warehouse, so POS stock is real inventory. */
@Getter
@Setter
@Entity
@Table(name = "pos_outlets")
public class PosOutlet {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String code;
    private String name;
    private String address;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "warehouse_id")
    private com.orvanta.erp.inventory.Warehouse warehouse;
    private boolean active = true;
}
