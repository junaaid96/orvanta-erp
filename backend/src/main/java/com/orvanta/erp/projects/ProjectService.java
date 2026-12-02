package com.orvanta.erp.projects;

import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.common.CurrentUser;
import com.orvanta.erp.common.Money;
import com.orvanta.erp.common.NotFoundException;
import com.orvanta.erp.common.PageResponse;
import com.orvanta.erp.hr.Employee;
import com.orvanta.erp.hr.EmployeeService;
import com.orvanta.erp.partners.CustomerRepository;
import com.orvanta.erp.projects.ProjectDtos.*;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Projects with a kanban task board, timesheets and live budget-vs-actual. Actual cost = tagged expenses + labour
 * (hours × the employee's hourly cost, derived from monthly salary / 176 standard hours).
 */
@Service
@Transactional(readOnly = true)
public class ProjectService {
    static final BigDecimal STANDARD_MONTHLY_HOURS = BigDecimal.valueOf(176);

    private final ProjectRepository projects;
    private final ProjectTaskRepository tasks;
    private final TimesheetRepository timesheets;
    private final CustomerRepository customers;
    private final EmployeeService employees;
    private final JdbcClient jdbc;
    private final AuditService audit;

    ProjectService(ProjectRepository projects, ProjectTaskRepository tasks, TimesheetRepository timesheets,
                   CustomerRepository customers, EmployeeService employees, JdbcClient jdbc, AuditService audit) {
        this.projects = projects;
        this.tasks = tasks;
        this.timesheets = timesheets;
        this.customers = customers;
        this.employees = employees;
        this.jdbc = jdbc;
        this.audit = audit;
    }

    static boolean canManage() {
        return CurrentUser.hasRole("ADMIN") || CurrentUser.hasRole("MANAGER");
    }

    record Metrics(BigDecimal expenseCost, BigDecimal labourCost, BigDecimal hours, int tasks, int done) {
        static final Metrics EMPTY = new Metrics(BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, 0, 0);
    }

    public PageResponse<ProjectSummary> search(String q, Project.Status status, int page, int size) {
        Page<Project> result = projects.search(q == null ? "" : q.trim().toLowerCase(), status,
                PageRequest.of(page, Math.min(size, 100), Sort.by(Sort.Direction.DESC, "startDate", "id")));
        Map<Long, Metrics> metrics = metrics(result.getContent().stream().map(Project::getId).toList());
        return PageResponse.of(result, p -> summary(p, metrics.getOrDefault(p.getId(), Metrics.EMPTY)));
    }

    public List<ProjectOption> options() {
        return projects.findAll(Sort.by("code")).stream()
                .filter(p -> p.getStatus() != Project.Status.CANCELLED)
                .map(p -> new ProjectOption(p.getId(), p.getCode(), p.getName())).toList();
    }

    public ProjectDetail get(Long id) {
        Project p = find(id);
        ProjectSummary summary = summary(p, metrics(List.of(id)).getOrDefault(id, Metrics.EMPTY));
        List<ProjectExpense> expenses = jdbc.sql("""
                        SELECT id, number, expense_date, description, amount FROM expenses
                        WHERE project_id = :id ORDER BY expense_date DESC, id DESC LIMIT 50
                        """).param("id", id)
                .query((rs, i) -> new ProjectExpense(rs.getLong(1), rs.getString(2), rs.getObject(3, LocalDate.class),
                        rs.getString(4), rs.getBigDecimal(5))).list();
        return new ProjectDetail(summary, p.getDescription(),
                tasks.findByProjectIdOrderByIdAsc(id).stream().map(ProjectService::view).toList(), expenses);
    }

    @Transactional
    public ProjectSummary create(ProjectRequest req) {
        if (projects.existsByCodeIgnoreCase(req.code().trim())) {
            throw new BusinessException("Project code " + req.code() + " already exists");
        }
        Project p = new Project();
        apply(p, req);
        projects.save(p);
        audit.record("CREATED", "Project", p.getId(), "Created project %s (budget %s)".formatted(p.getName(), p.getBudget().toPlainString()));
        return summary(p, Metrics.EMPTY);
    }

    @Transactional
    public ProjectSummary update(Long id, ProjectRequest req) {
        Project p = find(id);
        Project.Status before = p.getStatus();
        if (!p.getCode().equalsIgnoreCase(req.code().trim()) && projects.existsByCodeIgnoreCase(req.code().trim())) {
            throw new BusinessException("Project code " + req.code() + " already exists");
        }
        apply(p, req);
        audit.record("UPDATED", "Project", p.getId(), before == p.getStatus() ? "Updated project " + p.getName()
                : "Project %s: %s → %s".formatted(p.getName(), before, p.getStatus()));
        return summary(p, metrics(List.of(id)).getOrDefault(id, Metrics.EMPTY));
    }

    @Transactional
    public TaskView addTask(Long projectId, TaskRequest req) {
        Project p = find(projectId);
        ProjectTask t = new ProjectTask();
        t.setProject(p);
        applyTask(t, req);
        tasks.save(t);
        audit.record("CREATED", "Project", p.getId(), "Added task \"%s\"".formatted(t.getTitle()));
        return view(t);
    }

    @Transactional
    public TaskView updateTask(Long taskId, TaskRequest req) {
        ProjectTask t = findTask(taskId);
        applyTask(t, req);
        return view(t);
    }

    @Transactional
    public TaskView moveTask(Long taskId, ProjectTask.Status status) {
        ProjectTask t = findTask(taskId);
        ProjectTask.Status before = t.getStatus();
        boolean assignee = t.getAssignee() != null && t.getAssignee().getUser() != null
                && t.getAssignee().getUser().getUsername().equals(CurrentUser.username());
        if (!canManage() && !assignee) {
            throw new AccessDeniedException("Only managers or the assignee can move this task");
        }
        t.setStatus(status);
        if (before != status) {
            audit.record("UPDATED", "Project", t.getProject().getId(), "Task \"%s\": %s → %s".formatted(t.getTitle(), before, status));
        }
        return view(t);
    }

    @Transactional
    public void deleteTask(Long taskId) {
        ProjectTask t = findTask(taskId);
        audit.record("DELETED", "Project", t.getProject().getId(), "Deleted task \"%s\"".formatted(t.getTitle()));
        tasks.delete(t);
    }

    public PageResponse<TimesheetView> timesheets(Long projectId, int page, int size) {
        find(projectId);
        return PageResponse.of(timesheets.findByProjectId(projectId,
                PageRequest.of(page, Math.min(size, 200), Sort.by(Sort.Direction.DESC, "workDate", "id"))), ProjectService::view);
    }

    @Transactional
    public TimesheetView logTime(Long projectId, TimesheetRequest req) {
        Project p = find(projectId);
        if (p.getStatus() == Project.Status.COMPLETED || p.getStatus() == Project.Status.CANCELLED) {
            throw new BusinessException("Time cannot be logged on a closed project");
        }
        if (req.workDate().isAfter(LocalDate.now())) {
            throw new BusinessException("Time cannot be logged for a future date");
        }
        Employee employee;
        if (req.employeeId() == null) {
            employee = employees.forUser(CurrentUser.username())
                    .orElseThrow(() -> new BusinessException("Your user is not linked to an employee; choose an employee"));
        } else {
            employee = employees.require(req.employeeId());
            boolean self = employee.getUser() != null && employee.getUser().getUsername().equals(CurrentUser.username());
            if (!self && !canManage()) {
                throw new AccessDeniedException("You can only log your own time");
            }
        }
        Timesheet ts = new Timesheet();
        ts.setProject(p);
        if (req.taskId() != null) {
            ProjectTask task = findTask(req.taskId());
            if (!task.getProject().getId().equals(projectId)) {
                throw new BusinessException("That task belongs to another project");
            }
            ts.setTask(task);
        }
        ts.setEmployee(employee);
        ts.setWorkDate(req.workDate());
        ts.setHours(req.hours().setScale(2, RoundingMode.HALF_UP));
        ts.setNote(req.note() == null || req.note().isBlank() ? null : req.note().trim());
        ts.setCreatedBy(CurrentUser.username());
        timesheets.save(ts);
        audit.record("CREATED", "Project", p.getId(), "%s logged %sh on %s".formatted(employee.getFullName(),
                ts.getHours().stripTrailingZeros().toPlainString(), ts.getWorkDate()));
        return view(ts);
    }

    @Transactional
    public void deleteTimesheet(Long id) {
        Timesheet ts = timesheets.findById(id).orElseThrow(() -> new NotFoundException("Timesheet", id));
        if (!canManage() && !ts.getCreatedBy().equals(CurrentUser.username())) {
            throw new AccessDeniedException("You can only delete your own entries");
        }
        audit.record("DELETED", "Project", ts.getProject().getId(), "Removed %sh timesheet of %s".formatted(
                ts.getHours().stripTrailingZeros().toPlainString(), ts.getEmployee().getFullName()));
        timesheets.delete(ts);
    }

    /** One aggregate query for all requested projects (no N+1). */
    Map<Long, Metrics> metrics(List<Long> ids) {
        if (ids.isEmpty()) {
            return Map.of();
        }
        return jdbc.sql("""
                        SELECT p.id,
                               COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.project_id = p.id), 0),
                               COALESCE((SELECT SUM(t.hours * emp.base_salary / :std) FROM timesheets t
                                         JOIN employees emp ON emp.id = t.employee_id WHERE t.project_id = p.id), 0),
                               COALESCE((SELECT SUM(t.hours) FROM timesheets t WHERE t.project_id = p.id), 0),
                               (SELECT COUNT(*) FROM project_tasks k WHERE k.project_id = p.id),
                               (SELECT COUNT(*) FROM project_tasks k WHERE k.project_id = p.id AND k.status = 'DONE')
                        FROM projects p WHERE p.id IN (:ids)
                        """).param("std", STANDARD_MONTHLY_HOURS).param("ids", ids)
                .query((rs, i) -> Map.entry(rs.getLong(1), new Metrics(Money.round(rs.getBigDecimal(2)),
                        Money.round(rs.getBigDecimal(3)), rs.getBigDecimal(4).setScale(2, RoundingMode.HALF_UP),
                        rs.getInt(5), rs.getInt(6))))
                .list().stream().collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
    }

    static ProjectSummary summary(Project p, Metrics m) {
        BigDecimal actual = m.expenseCost().add(m.labourCost());
        int used = p.getBudget().signum() == 0 ? 0
                : actual.multiply(Money.HUNDRED).divide(p.getBudget(), 0, RoundingMode.HALF_UP).intValue();
        int progress = m.tasks() == 0 ? (p.getStatus() == Project.Status.COMPLETED ? 100 : 0) : m.done() * 100 / m.tasks();
        return new ProjectSummary(p.getId(), p.getCode(), p.getName(),
                p.getCustomer() == null ? null : p.getCustomer().getId(), p.getCustomer() == null ? null : p.getCustomer().getName(),
                p.getManager() == null ? null : p.getManager().getId(), p.getManager() == null ? null : p.getManager().getFullName(),
                p.getStatus(), p.getStartDate(), p.getEndDate(), p.getBudget(), m.expenseCost(), m.labourCost(), actual, used,
                m.hours(), m.tasks(), m.done(), progress, health(p, actual, used, progress));
    }

    static Health health(Project p, BigDecimal actual, int usedPct, int progressPct) {
        if (p.getStatus() == Project.Status.COMPLETED || p.getStatus() == Project.Status.CANCELLED) {
            return Health.CLOSED;
        }
        if (p.getBudget().signum() > 0 && actual.compareTo(p.getBudget()) > 0) {
            return Health.OVER_BUDGET;
        }
        if (p.getEndDate() != null && p.getEndDate().isBefore(LocalDate.now())) {
            return Health.OVERDUE;
        }
        if (usedPct >= 50 && usedPct > progressPct + 20) {
            return Health.AT_RISK;
        }
        return Health.ON_TRACK;
    }

    private void apply(Project p, ProjectRequest req) {
        if (req.startDate() != null && req.endDate() != null && req.endDate().isBefore(req.startDate())) {
            throw new BusinessException("End date must be on or after the start date");
        }
        p.setCode(req.code().trim().toUpperCase());
        p.setName(req.name().trim());
        p.setDescription(req.description() == null || req.description().isBlank() ? null : req.description().trim());
        p.setCustomer(req.customerId() == null ? null
                : customers.findById(req.customerId()).orElseThrow(() -> new NotFoundException("Customer", req.customerId())));
        p.setManager(req.managerId() == null ? null : employees.require(req.managerId()));
        p.setStatus(req.status());
        p.setStartDate(req.startDate());
        p.setEndDate(req.endDate());
        p.setBudget(Money.round(req.budget()));
    }

    private void applyTask(ProjectTask t, TaskRequest req) {
        t.setTitle(req.title().trim());
        t.setDescription(req.description() == null || req.description().isBlank() ? null : req.description().trim());
        t.setAssignee(req.assigneeId() == null ? null : employees.require(req.assigneeId()));
        if (req.status() != null) {
            t.setStatus(req.status());
        }
        if (req.priority() != null) {
            t.setPriority(req.priority());
        }
        t.setDueDate(req.dueDate());
        t.setEstimateHours(req.estimateHours());
    }

    private Project find(Long id) {
        return projects.findById(id).orElseThrow(() -> new NotFoundException("Project", id));
    }

    private ProjectTask findTask(Long id) {
        return tasks.findById(id).orElseThrow(() -> new NotFoundException("Task", id));
    }

    static TaskView view(ProjectTask t) {
        boolean overdue = t.getDueDate() != null && t.getStatus() != ProjectTask.Status.DONE && t.getDueDate().isBefore(LocalDate.now());
        return new TaskView(t.getId(), t.getProject().getId(), t.getTitle(), t.getDescription(),
                t.getAssignee() == null ? null : t.getAssignee().getId(), t.getAssignee() == null ? null : t.getAssignee().getFullName(),
                t.getStatus(), t.getPriority(), t.getDueDate(), t.getEstimateHours(), overdue);
    }

    static TimesheetView view(Timesheet ts) {
        return new TimesheetView(ts.getId(), ts.getProject().getId(), ts.getTask() == null ? null : ts.getTask().getId(),
                ts.getTask() == null ? null : ts.getTask().getTitle(), ts.getEmployee().getId(), ts.getEmployee().getFullName(),
                ts.getWorkDate(), ts.getHours(), ts.getNote(), ts.getCreatedBy(), ts.getCreatedAt());
    }
}
