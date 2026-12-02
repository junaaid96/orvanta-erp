package com.orvanta.erp.hr;

import jakarta.persistence.*;
import java.math.BigDecimal;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "payslips")
public class Payslip {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "run_id")
    private PayrollRun run;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "employee_id")
    private Employee employee;
    private BigDecimal basic;
    private BigDecimal housing;
    private BigDecimal otherAllowances;
    private BigDecimal gross;
    private int unpaidLeaveDays;
    private BigDecimal unpaidDeduction;
    private BigDecimal incomeTax;
    private BigDecimal providentFund;
    private BigDecimal net;
}
