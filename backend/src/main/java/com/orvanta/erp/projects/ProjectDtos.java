package com.orvanta.erp.projects;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class ProjectDtos {
    private ProjectDtos() {
    }

    public enum Health { ON_TRACK, AT_RISK, OVER_BUDGET, OVERDUE, CLOSED }

    public record ProjectSummary(Long id, String code, String name, Long customerId, String customerName, Long managerId,
                                 String managerName, Project.Status status, LocalDate startDate, LocalDate endDate,
                                 BigDecimal budget, BigDecimal expenseCost, BigDecimal labourCost, BigDecimal actualCost,
                                 int budgetUsedPct, BigDecimal hours, int tasksTotal, int tasksDone, int progressPct,
                                 Health health) {
    }

    public record TaskView(Long id, Long projectId, String title, String description, Long assigneeId, String assigneeName,
                           ProjectTask.Status status, ProjectTask.Priority priority, LocalDate dueDate,
                           BigDecimal estimateHours, boolean overdue) {
    }

    public record TimesheetView(Long id, Long projectId, Long taskId, String taskTitle, Long employeeId, String employeeName,
                                LocalDate workDate, BigDecimal hours, String note, String createdBy, Instant createdAt) {
    }

    public record ProjectExpense(Long id, String number, LocalDate date, String description, BigDecimal amount) {
    }

    public record ProjectDetail(ProjectSummary summary, String description, List<TaskView> tasks,
                                List<ProjectExpense> expenses) {
    }

    public record ProjectRequest(@NotBlank @Size(max = 20) String code, @NotBlank @Size(max = 160) String name,
                                 @Size(max = 500) String description, Long customerId, Long managerId,
                                 @NotNull Project.Status status, LocalDate startDate, LocalDate endDate,
                                 @NotNull @DecimalMin("0") BigDecimal budget) {
    }

    public record TaskRequest(@NotBlank @Size(max = 200) String title, @Size(max = 1000) String description, Long assigneeId,
                              ProjectTask.Status status, ProjectTask.Priority priority, LocalDate dueDate,
                              @DecimalMin("0") @DecimalMax("9999") BigDecimal estimateHours) {
    }

    public record MoveTaskRequest(@NotNull ProjectTask.Status status) {
    }

    public record TimesheetRequest(Long employeeId, Long taskId, @NotNull LocalDate workDate,
                                   @NotNull @DecimalMin(value = "0.25") @DecimalMax("24") BigDecimal hours,
                                   @Size(max = 255) String note) {
    }

    public record ProjectOption(Long id, String code, String name) {
    }
}
