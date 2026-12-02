package com.orvanta.erp.partners;

import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;

public final class PartnerDtos {
    private PartnerDtos() {
    }

    public record CustomerRequest(@NotBlank @Size(max = 20) String code, @NotBlank @Size(max = 160) String name,
                                  @NotNull CustomerType type, @Size(max = 120) String contactPerson,
                                  @Email @Size(max = 160) String email, @Size(max = 40) String phone,
                                  @Size(max = 255) String address, @Size(max = 80) String city, @Size(max = 80) String region,
                                  @NotNull @PositiveOrZero BigDecimal creditLimit, @Min(0) @Max(365) int paymentTermsDays,
                                  Long salesRepId, Boolean active) {
    }

    public record CustomerView(Long id, String code, String name, CustomerType type, String contactPerson, String email,
                               String phone, String address, String city, String region, BigDecimal creditLimit,
                               int paymentTermsDays, Long salesRepId, String salesRepName, boolean active,
                               BigDecimal outstanding, Instant createdAt) {
    }

    public record SupplierRequest(@NotBlank @Size(max = 20) String code, @NotBlank @Size(max = 160) String name,
                                  @Size(max = 120) String contactPerson, @Email @Size(max = 160) String email,
                                  @Size(max = 40) String phone, @Size(max = 255) String address, @Size(max = 80) String city,
                                  @Min(0) @Max(365) int paymentTermsDays, @Min(0) @Max(365) int leadTimeDays, Boolean active) {
    }

    public record SupplierView(Long id, String code, String name, String contactPerson, String email, String phone,
                               String address, String city, int paymentTermsDays, int leadTimeDays, boolean active,
                               BigDecimal payable, Instant createdAt) {
    }
}
