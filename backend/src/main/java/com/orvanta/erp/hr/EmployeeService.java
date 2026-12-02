package com.orvanta.erp.hr;

import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.common.NotFoundException;
import com.orvanta.erp.common.PageResponse;
import com.orvanta.erp.hr.HrDtos.DepartmentRequest;
import com.orvanta.erp.hr.HrDtos.DepartmentView;
import com.orvanta.erp.hr.HrDtos.EmployeeRequest;
import com.orvanta.erp.hr.HrDtos.EmployeeView;
import com.orvanta.erp.hr.HrEnums.EmployeeStatus;
import com.orvanta.erp.hr.HrEnums.LeaveStatus;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class EmployeeService {
    private final EmployeeRepository employees;
    private final DepartmentRepository departments;
    private final LeaveRequestRepository leave;
    private final AuditService audit;

    EmployeeService(EmployeeRepository employees, DepartmentRepository departments, LeaveRequestRepository leave, AuditService audit) {
        this.employees = employees;
        this.departments = departments;
        this.leave = leave;
        this.audit = audit;
    }

    public List<DepartmentView> departments() {
        Map<Long, Long> counts = employees.headcounts().stream()
                .collect(Collectors.toMap(r -> (Long) r[0], r -> (Long) r[1]));
        return departments.findAll(Sort.by("name")).stream()
                .map(d -> new DepartmentView(d.getId(), d.getCode(), d.getName(), counts.getOrDefault(d.getId(), 0L)))
                .toList();
    }

    @Transactional
    public DepartmentView createDepartment(DepartmentRequest req) {
        if (departments.existsByCodeIgnoreCase(req.code().trim())) {
            throw new BusinessException("Department code " + req.code() + " already exists");
        }
        Department d = new Department();
        d.setCode(req.code().trim().toUpperCase());
        d.setName(req.name().trim());
        departments.save(d);
        audit.record("CREATED", "Department", d.getId(), "Created department " + d.getName());
        return new DepartmentView(d.getId(), d.getCode(), d.getName(), 0);
    }

    public PageResponse<EmployeeView> search(String q, Long departmentId, EmployeeStatus status, int page, int size) {
        Page<Employee> result = employees.search(q == null ? "" : q.trim().toLowerCase(), departmentId, status,
                PageRequest.of(page, Math.min(size, 200), Sort.by("code")));
        Set<Long> onLeave = onLeaveToday();
        return PageResponse.of(result, e -> view(e, onLeave.contains(e.getId())));
    }

    public EmployeeView get(Long id) {
        return view(find(id), onLeaveToday().contains(id));
    }

    /** Lightweight id → name list for pickers (projects, timesheets). */
    public List<Map<String, Object>> options() {
        return employees.findAll(Sort.by("fullName")).stream()
                .filter(e -> e.getStatus() != EmployeeStatus.TERMINATED)
                .map(e -> Map.<String, Object>of("id", e.getId(), "name", e.getFullName(), "code", e.getCode()))
                .toList();
    }

    @Transactional
    public EmployeeView create(EmployeeRequest req) {
        if (employees.existsByCodeIgnoreCase(req.code().trim())) {
            throw new BusinessException("Employee code " + req.code() + " already exists");
        }
        Employee e = new Employee();
        apply(e, req);
        employees.save(e);
        audit.record("CREATED", "Employee", e.getId(), "Hired %s as %s".formatted(e.getFullName(), e.getJobTitle()));
        return view(e, false);
    }

    @Transactional
    public EmployeeView update(Long id, EmployeeRequest req) {
        Employee e = find(id);
        String oldSalary = e.getBaseSalary().toPlainString();
        EmployeeStatus oldStatus = e.getStatus();
        if (!e.getCode().equalsIgnoreCase(req.code().trim()) && employees.existsByCodeIgnoreCase(req.code().trim())) {
            throw new BusinessException("Employee code " + req.code() + " already exists");
        }
        apply(e, req);
        StringBuilder summary = new StringBuilder("Updated " + e.getFullName());
        if (!oldSalary.equals(e.getBaseSalary().toPlainString())) {
            summary.append("; salary ").append(oldSalary).append(" → ").append(e.getBaseSalary().toPlainString());
        }
        if (oldStatus != e.getStatus()) {
            summary.append("; status ").append(oldStatus).append(" → ").append(e.getStatus());
        }
        audit.record("UPDATED", "Employee", e.getId(), summary.toString());
        return view(e, onLeaveToday().contains(id));
    }

    /** Links an employee record to a login so self-service (my leave, my timesheets) works. */
    @Transactional
    public void linkUser(Long employeeId, com.orvanta.erp.security.User user) {
        Employee e = find(employeeId);
        e.setUser(user);
        audit.record("UPDATED", "Employee", e.getId(), "Linked %s to login %s".formatted(e.getFullName(), user.getUsername()));
    }

    /** Lookup used by other modules (projects, timesheets). */
    public Employee require(Long id) {
        return find(id);
    }

    public java.util.Optional<Employee> forUser(String username) {
        return employees.findByUserUsername(username);
    }

    Employee find(Long id) {
        return employees.findById(id).orElseThrow(() -> new NotFoundException("Employee", id));
    }

    private void apply(Employee e, EmployeeRequest req) {
        e.setCode(req.code().trim().toUpperCase());
        e.setFullName(req.fullName().trim());
        e.setEmail(blankToNull(req.email()));
        e.setPhone(blankToNull(req.phone()));
        e.setDepartment(req.departmentId() == null ? null
                : departments.findById(req.departmentId()).orElseThrow(() -> new NotFoundException("Department", req.departmentId())));
        e.setJobTitle(blankToNull(req.jobTitle()));
        e.setHireDate(req.hireDate());
        e.setBaseSalary(req.baseSalary());
        e.setStatus(req.status());
        e.setBankAccount(blankToNull(req.bankAccount()));
    }

    private Set<Long> onLeaveToday() {
        LocalDate today = LocalDate.now();
        return leave.approvedBetween(today, today).stream().map(l -> l.getEmployee().getId()).collect(Collectors.toSet());
    }

    static EmployeeView view(Employee e, boolean onLeaveToday) {
        Department d = e.getDepartment();
        return new EmployeeView(e.getId(), e.getCode(), e.getFullName(), e.getEmail(), e.getPhone(),
                d == null ? null : d.getId(), d == null ? null : d.getName(), e.getJobTitle(), e.getHireDate(),
                e.getBaseSalary(), e.getStatus(), e.getBankAccount(), e.getUser() == null ? null : e.getUser().getUsername(),
                onLeaveToday);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    static final Set<LeaveStatus> ACTIVE_LEAVE = Set.of(LeaveStatus.PENDING, LeaveStatus.APPROVED);
}
