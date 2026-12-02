package com.orvanta.erp.settings;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

/** Single-row company profile and policy settings (id is always 1). */
@Getter
@Setter
@Entity
@Table(name = "company_settings")
public class CompanySettings {
    public static final short SINGLETON_ID = 1;

    @Id
    private Short id = SINGLETON_ID;
    private String name;
    private String legalName;
    private String taxId;
    private String email;
    private String phone;
    private String address;
    private String baseCurrency;
    private short fiscalYearStartMonth = 1;
    private BigDecimal approvalThreshold;
    private String updatedBy;
    private Instant updatedAt = Instant.now();
}
