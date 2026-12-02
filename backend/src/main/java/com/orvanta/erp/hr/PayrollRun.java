package com.orvanta.erp.hr;

import com.orvanta.erp.hr.HrEnums.PayrollStatus;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "payroll_runs")
public class PayrollRun {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String number;
    /** yyyy-MM */
    private String period;
    @Enumerated(EnumType.STRING)
    private PayrollStatus status = PayrollStatus.DRAFT;
    private BigDecimal gross = BigDecimal.ZERO;
    private BigDecimal deductions = BigDecimal.ZERO;
    private BigDecimal net = BigDecimal.ZERO;
    private LocalDate payDate;
    private Long journalEntryId;
    private String createdBy;
    private Instant createdAt = Instant.now();
    private String postedBy;
    private Instant postedAt;
    @OneToMany(mappedBy = "run", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id")
    private List<Payslip> payslips = new ArrayList<>();
}
