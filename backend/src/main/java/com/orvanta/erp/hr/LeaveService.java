package com.orvanta.erp.hr;

import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.common.CurrentUser;
import com.orvanta.erp.common.NotFoundException;
import com.orvanta.erp.common.PageResponse;
import com.orvanta.erp.common.events.DomainEvents.LeaveDecided;
import com.orvanta.erp.common.events.DomainEvents.LeaveRequested;
import com.orvanta.erp.hr.HrDtos.LeaveBalance;
import com.orvanta.erp.hr.HrDtos.LeaveRequestDto;
import com.orvanta.erp.hr.HrDtos.LeaveView;
import com.orvanta.erp.hr.HrDtos.MyHr;
import com.orvanta.erp.hr.HrEnums.LeaveStatus;
import com.orvanta.erp.hr.HrEnums.LeaveType;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.List;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Leave requests with entitlement checks, overlap protection and maker-checker approval. */
@Service
@Transactional(readOnly = true)
public class LeaveService {
    private final LeaveRequestRepository leave;
    private final EmployeeRepository employees;
    private final AuditService audit;
    private final ApplicationEventPublisher events;

    LeaveService(LeaveRequestRepository leave, EmployeeRepository employees, AuditService audit, ApplicationEventPublisher events) {
        this.leave = leave;
        this.employees = employees;
        this.audit = audit;
        this.events = events;
    }

    static boolean isHrManager() {
        return CurrentUser.hasRole("ADMIN") || CurrentUser.hasRole("MANAGER");
    }

    public PageResponse<LeaveView> search(Long employeeId, LeaveStatus status, boolean mine, int page, int size) {
        Long filter = employeeId;
        if (mine || !isHrManager()) {
            filter = employees.findByUserUsername(CurrentUser.username()).map(Employee::getId).orElse(-1L);
        }
        return PageResponse.of(leave.search(filter, status,
                PageRequest.of(page, Math.min(size, 200), Sort.by(Sort.Direction.DESC, "startDate", "id"))), LeaveService::view);
    }

    public MyHr me() {
        Employee e = employees.findByUserUsername(CurrentUser.username()).orElse(null);
        if (e == null) {
            return new MyHr(null, List.of());
        }
        return new MyHr(EmployeeService.view(e, false), balances(e.getId(), LocalDate.now().getYear()));
    }

    public List<LeaveBalance> balances(Long employeeId, int year) {
        LocalDate from = LocalDate.of(year, 1, 1);
        LocalDate to = LocalDate.of(year, 12, 31);
        List<LeaveRequest> taken = leave.overlapping(employeeId, EmployeeService.ACTIVE_LEAVE, from, to);
        return Arrays.stream(LeaveType.values()).map(type -> {
            int used = taken.stream().filter(l -> l.getLeaveType() == type && l.getStatus() == LeaveStatus.APPROVED)
                    .mapToInt(l -> daysWithin(l, from, to)).sum();
            int pending = taken.stream().filter(l -> l.getLeaveType() == type && l.getStatus() == LeaveStatus.PENDING)
                    .mapToInt(l -> daysWithin(l, from, to)).sum();
            Integer remaining = type.entitlement < 0 ? null : Math.max(0, type.entitlement - used - pending);
            return new LeaveBalance(type, type.entitlement, used, pending, remaining);
        }).toList();
    }

    @Transactional
    public LeaveView request(LeaveRequestDto req) {
        Employee employee;
        if (req.employeeId() == null) {
            employee = employees.findByUserUsername(CurrentUser.username())
                    .orElseThrow(() -> new BusinessException("Your user is not linked to an employee record"));
        } else {
            employee = employees.findById(req.employeeId()).orElseThrow(() -> new NotFoundException("Employee", req.employeeId()));
            boolean self = employee.getUser() != null && employee.getUser().getUsername().equals(CurrentUser.username());
            if (!self && !isHrManager()) {
                throw new AccessDeniedException("You can only request leave for yourself");
            }
        }
        if (req.endDate().isBefore(req.startDate())) {
            throw new BusinessException("End date must be on or after the start date");
        }
        if (req.startDate().getYear() != req.endDate().getYear()) {
            throw new BusinessException("Split leave that spans two calendar years into two requests");
        }
        int days = (int) ChronoUnit.DAYS.between(req.startDate(), req.endDate()) + 1;
        if (!leave.overlapping(employee.getId(), EmployeeService.ACTIVE_LEAVE, req.startDate(), req.endDate()).isEmpty()) {
            throw new BusinessException("These dates overlap an existing leave request");
        }
        if (req.leaveType().entitlement >= 0) {
            LeaveBalance balance = balances(employee.getId(), req.startDate().getYear()).stream()
                    .filter(b -> b.type() == req.leaveType()).findFirst().orElseThrow();
            if (days > balance.remaining()) {
                throw new BusinessException("Only %d %s leave day(s) remain for %d".formatted(balance.remaining(),
                        req.leaveType().name().toLowerCase(), req.startDate().getYear()));
            }
        }
        LeaveRequest l = new LeaveRequest();
        l.setEmployee(employee);
        l.setLeaveType(req.leaveType());
        l.setStartDate(req.startDate());
        l.setEndDate(req.endDate());
        l.setDays(days);
        l.setReason(req.reason() == null || req.reason().isBlank() ? null : req.reason().trim());
        l.setCreatedBy(CurrentUser.username());
        leave.save(l);
        audit.record("CREATED", "LeaveRequest", l.getId(), "%s requested %d day(s) of %s leave from %s"
                .formatted(employee.getFullName(), days, req.leaveType().name().toLowerCase(), req.startDate()));
        events.publishEvent(new LeaveRequested(l.getId(), employee.getFullName(), req.leaveType().name(), req.startDate(), days));
        return view(l);
    }

    @Transactional
    public LeaveView decide(Long id, boolean approve) {
        LeaveRequest l = find(id);
        if (l.getStatus() != LeaveStatus.PENDING) {
            throw new BusinessException("Only pending requests can be decided");
        }
        if (!isHrManager()) {
            throw new AccessDeniedException("Only managers can decide leave");
        }
        Employee e = l.getEmployee();
        boolean self = e.getUser() != null && e.getUser().getUsername().equals(CurrentUser.username());
        if (self && !CurrentUser.hasRole("ADMIN")) {
            throw new BusinessException("You cannot approve your own leave (segregation of duties)");
        }
        l.setStatus(approve ? LeaveStatus.APPROVED : LeaveStatus.REJECTED);
        l.setDecidedBy(CurrentUser.username());
        l.setDecidedAt(Instant.now());
        audit.record(approve ? "APPROVED" : "REJECTED", "LeaveRequest", l.getId(),
                "%s leave for %s (%d day(s))".formatted(approve ? "Approved" : "Rejected", e.getFullName(), l.getDays()));
        events.publishEvent(new LeaveDecided(l.getId(), e.getFullName(), l.getStatus().name(), CurrentUser.username()));
        return view(l);
    }

    @Transactional
    public LeaveView cancel(Long id) {
        LeaveRequest l = find(id);
        boolean self = l.getEmployee().getUser() != null && l.getEmployee().getUser().getUsername().equals(CurrentUser.username());
        if (!self && !isHrManager()) {
            throw new AccessDeniedException("You can only cancel your own leave");
        }
        if (l.getStatus() == LeaveStatus.REJECTED || l.getStatus() == LeaveStatus.CANCELLED) {
            throw new BusinessException("This request is already closed");
        }
        if (l.getStatus() == LeaveStatus.APPROVED && !l.getStartDate().isAfter(LocalDate.now())) {
            throw new BusinessException("Leave that has already started cannot be cancelled");
        }
        l.setStatus(LeaveStatus.CANCELLED);
        audit.record("CANCELLED", "LeaveRequest", l.getId(), "Cancelled leave for " + l.getEmployee().getFullName());
        return view(l);
    }

    private LeaveRequest find(Long id) {
        return leave.findById(id).orElseThrow(() -> new NotFoundException("LeaveRequest", id));
    }

    /** Days of a leave request that fall inside [from, to]. */
    static int daysWithin(LeaveRequest l, LocalDate from, LocalDate to) {
        LocalDate s = l.getStartDate().isBefore(from) ? from : l.getStartDate();
        LocalDate e = l.getEndDate().isAfter(to) ? to : l.getEndDate();
        return e.isBefore(s) ? 0 : (int) ChronoUnit.DAYS.between(s, e) + 1;
    }

    static LeaveView view(LeaveRequest l) {
        Employee e = l.getEmployee();
        return new LeaveView(l.getId(), e.getId(), e.getFullName(), e.getDepartment() == null ? null : e.getDepartment().getName(),
                l.getLeaveType(), l.getStartDate(), l.getEndDate(), l.getDays(), l.getReason(), l.getStatus(), l.getDecidedBy(),
                l.getDecidedAt(), l.getCreatedBy(), l.getCreatedAt());
    }
}
