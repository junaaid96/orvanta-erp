package com.orvanta.erp.settings;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;

public final class SettingsDtos {
    private SettingsDtos() {
    }

    public record CompanyView(String name, String legalName, String taxId, String email, String phone, String address,
                              String baseCurrency, int fiscalYearStartMonth, BigDecimal approvalThreshold, String updatedBy,
                              Instant updatedAt) {
        static CompanyView of(CompanySettings s) {
            return new CompanyView(s.getName(), s.getLegalName(), s.getTaxId(), s.getEmail(), s.getPhone(), s.getAddress(),
                    s.getBaseCurrency(), s.getFiscalYearStartMonth(), s.getApprovalThreshold(), s.getUpdatedBy(), s.getUpdatedAt());
        }
    }

    public record CompanyRequest(@NotBlank @Size(max = 160) String name, @Size(max = 200) String legalName,
                                 @Size(max = 60) String taxId, @Email @Size(max = 160) String email, @Size(max = 40) String phone,
                                 @Size(max = 255) String address, @Min(1) @Max(12) int fiscalYearStartMonth,
                                 @NotNull @DecimalMin("0") BigDecimal approvalThreshold) {
    }

    public record CurrencyView(String code, String name, String symbol, BigDecimal rateToBase, boolean base, boolean active,
                               Instant updatedAt) {
        static CurrencyView of(Currency c) {
            return new CurrencyView(c.getCode(), c.getName(), c.getSymbol(), c.getRateToBase(), c.isBase(), c.isActive(), c.getUpdatedAt());
        }
    }

    public record CurrencyRequest(@NotBlank @Pattern(regexp = "[A-Z]{3}", message = "must be a 3-letter ISO code") String code,
                                  @NotBlank @Size(max = 60) String name, @NotBlank @Size(max = 8) String symbol,
                                  @NotNull @DecimalMin(value = "0.000001") BigDecimal rateToBase, Boolean active) {
    }
}
