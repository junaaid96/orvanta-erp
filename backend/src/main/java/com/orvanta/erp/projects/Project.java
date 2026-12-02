package com.orvanta.erp.projects;

import com.orvanta.erp.common.Auditable;
import com.orvanta.erp.hr.Employee;
import com.orvanta.erp.partners.Customer;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "projects")
public class Project extends Auditable {
    public enum Status { PLANNED, ACTIVE, ON_HOLD, COMPLETED, CANCELLED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String code;
    private String name;
    private String description;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "customer_id")
    private Customer customer;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "manager_employee_id")
    private Employee manager;
    @Enumerated(EnumType.STRING)
    private Status status = Status.PLANNED;
    private LocalDate startDate;
    private LocalDate endDate;
    private BigDecimal budget = BigDecimal.ZERO;
    @Version
    private long version;
}
