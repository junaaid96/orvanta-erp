package com.orvanta.erp.projects;

import com.orvanta.erp.common.Auditable;
import com.orvanta.erp.hr.Employee;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@Entity
@Table(name = "project_tasks")
public class ProjectTask extends Auditable {
    public enum Status { TODO, IN_PROGRESS, REVIEW, DONE }

    public enum Priority { LOW, MEDIUM, HIGH }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "project_id")
    private Project project;
    private String title;
    private String description;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "assignee_employee_id")
    private Employee assignee;
    @Enumerated(EnumType.STRING)
    private Status status = Status.TODO;
    @Enumerated(EnumType.STRING)
    private Priority priority = Priority.MEDIUM;
    private LocalDate dueDate;
    private BigDecimal estimateHours;
}
