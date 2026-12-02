package com.orvanta.erp.partners;

import com.orvanta.erp.common.Auditable;
import com.orvanta.erp.security.User;
import jakarta.persistence.*;
import java.math.BigDecimal;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "customers")
public class Customer extends Auditable {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String code;
    private String name;
    @Enumerated(EnumType.STRING)
    private CustomerType type = CustomerType.RETAIL;
    private String contactPerson;
    private String email;
    private String phone;
    private String address;
    private String city;
    private String region;
    private BigDecimal creditLimit = BigDecimal.ZERO;
    private int paymentTermsDays = 30;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "sales_rep_id")
    private User salesRep;
    private boolean active = true;
    /** POS loyalty balance: 1 point per 100 spent, 1 point = 1 unit of base currency when redeemed. */
    private int loyaltyPoints;
}
