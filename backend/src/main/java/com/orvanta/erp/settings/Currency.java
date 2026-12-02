package com.orvanta.erp.settings;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "currencies")
public class Currency {
    @Id
    private String code;
    private String name;
    private String symbol;
    /** Units of base currency per one unit of this currency. */
    private BigDecimal rateToBase;
    @Column(name = "is_base")
    private boolean base;
    private boolean active = true;
    private Instant updatedAt = Instant.now();
}
