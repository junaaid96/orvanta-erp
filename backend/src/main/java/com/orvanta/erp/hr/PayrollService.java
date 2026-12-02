package com.orvanta.erp.hr;

import com.orvanta.erp.accounting.Accounts;
import com.orvanta.erp.accounting.JournalEntry;
import com.orvanta.erp.accounting.LedgerService;
import com.orvanta.erp.accounting.LedgerService.Posting;
import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.common.CurrentUser;
import com.orvanta.erp.common.DocumentNumberService;
import com.orvanta.erp.common.NotFoundException;
import com.orvanta.erp.common.events.DomainEvents.PayrollPosted;
import com.orvanta.erp.hr.HrDtos.PayrollRunSummary;
import com.orvanta.erp.hr.HrDtos.PayrollRunView;
import com.orvanta.erp.hr.HrDtos.PayslipView;
import com.orvanta.erp.hr.HrEnums.EmployeeStatus;
import com.orvanta.erp.hr.HrEnums.LeaveType;
import com.orvanta.erp.hr.HrEnums.PayrollStatus;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Monthly payroll: generate a draft run from active employees (unpaid leave deducted), review it, then post it to the
 * general ledger: Dr Salaries expense / Cr Payroll withholdings payable / Cr Bank.
 */
@Service
@Transactional(readOnly = true)
public class PayrollService {
    private final PayrollRunRepository runs;
    private final EmployeeRepository employees;
    private final LeaveRequestRepository leave;
    private final PayrollCalculator calculator;
    private final LedgerService ledger;
    private final DocumentNumberService numbers;
    private final AuditService audit;
    private final ApplicationEventPublisher events;

    PayrollService(PayrollRunRepository runs, EmployeeRepository employees, LeaveRequestRepository leave,
                   PayrollCalculator calculator, LedgerService ledger, DocumentNumberService numbers, AuditService audit,
                   ApplicationEventPublisher events) {
        this.runs = runs;
        this.employees = employees;
        this.leave = leave;
        this.calculator = calculator;
        this.ledger = ledger;
        this.numbers = numbers;
        this.audit = audit;
        this.events = events;
    }

    public List<PayrollRunSummary> list() {
        return runs.findAllByOrderByPeriodDesc().stream().map(PayrollService::summary).toList();
    }

    public PayrollRunView get(Long id) {
        PayrollRun run = runs.findDetailedById(id).orElseThrow(() -> new NotFoundException("PayrollRun", id));
        return new PayrollRunView(summary(run), run.getPayslips().stream().map(PayrollService::view).toList());
    }

    @Transactional
    public PayrollRunView generate(String period) {
        YearMonth ym = YearMonth.parse(period);
        if (ym.isAfter(YearMonth.now().plusMonths(1))) {
            throw new BusinessException("Payroll can only be generated up to next month");
        }
        if (runs.existsByPeriod(period)) {
            throw new BusinessException("A payroll run for " + period + " already exists");
        }
        PayrollRun run = new PayrollRun();
        run.setNumber(numbers.next("PAY"));
        run.setPeriod(period);
        run.setCreatedBy(CurrentUser.username());
        fill(run, ym);
        if (run.getPayslips().isEmpty()) {
            throw new BusinessException("No active employees were hired by the end of " + period);
        }
        runs.save(run);
        audit.record("CREATED", "PayrollRun", run.getId(), "Generated payroll %s for %d employees, net %s"
                .formatted(period, run.getPayslips().size(), run.getNet().toPlainString()));
        return get(run.getId());
    }

    /** Re-computes a draft run (e.g. after salary changes or newly approved unpaid leave). */
    @Transactional
    public PayrollRunView recalculate(Long id) {
        PayrollRun run = find(id);
        requireDraft(run);
        run.getPayslips().clear();
        runs.flush();
        fill(run, YearMonth.parse(run.getPeriod()));
        audit.record("UPDATED", "PayrollRun", run.getId(), "Recalculated payroll " + run.getPeriod());
        return get(run.getId());
    }

    @Transactional
    public PayrollRunView post(Long id, LocalDate payDate) {
        PayrollRun run = find(id);
        requireDraft(run);
        LocalDate date = payDate != null ? payDate : YearMonth.parse(run.getPeriod()).atEndOfMonth();
        if (date.isAfter(LocalDate.now())) {
            throw new BusinessException("Pay date cannot be in the future");
        }
        BigDecimal expense = BigDecimal.ZERO;
        BigDecimal withholdings = BigDecimal.ZERO;
        for (Payslip p : run.getPayslips()) {
            expense = expense.add(p.getGross().subtract(p.getUnpaidDeduction()));
            withholdings = withholdings.add(p.getIncomeTax()).add(p.getProvidentFund());
        }
        Posting posting = new Posting().dr(Accounts.SALARIES, expense).cr(Accounts.BANK, run.getNet());
        if (withholdings.signum() > 0) {
            posting.cr(Accounts.PAYROLL_WITHHOLDINGS, withholdings);
        }
        JournalEntry je = ledger.post(date, "Payroll " + run.getPeriod() + " (" + run.getPayslips().size() + " employees)",
                "PAYROLL", run.getNumber(), posting);
        run.setJournalEntryId(je.getId());
        run.setPayDate(date);
        run.setStatus(PayrollStatus.POSTED);
        run.setPostedBy(CurrentUser.username());
        run.setPostedAt(Instant.now());
        audit.record("POSTED", "PayrollRun", run.getId(), "Posted payroll %s: net %s paid on %s (%s)"
                .formatted(run.getPeriod(), run.getNet().toPlainString(), date, je.getNumber()));
        events.publishEvent(new PayrollPosted(run.getId(), run.getPeriod(), run.getNet(), run.getPayslips().size()));
        return get(run.getId());
    }

    @Transactional
    public void delete(Long id) {
        PayrollRun run = find(id);
        requireDraft(run);
        runs.delete(run);
        audit.record("DELETED", "PayrollRun", id, "Discarded draft payroll " + run.getPeriod());
    }

    private void fill(PayrollRun run, YearMonth ym) {
        LocalDate from = ym.atDay(1);
        LocalDate to = ym.atEndOfMonth();
        Map<Long, Integer> unpaid = leave.approvedBetween(from, to).stream()
                .filter(l -> l.getLeaveType() == LeaveType.UNPAID)
                .collect(Collectors.groupingBy(l -> l.getEmployee().getId(),
                        Collectors.summingInt(l -> LeaveService.daysWithin(l, from, to))));
        BigDecimal gross = BigDecimal.ZERO;
        BigDecimal deductions = BigDecimal.ZERO;
        BigDecimal net = BigDecimal.ZERO;
        for (Employee e : employees.payable(EnumSet.of(EmployeeStatus.ACTIVE, EmployeeStatus.PROBATION), to)) {
            PayrollCalculator.Result r = calculator.calculate(e.getBaseSalary(), unpaid.getOrDefault(e.getId(), 0));
            Payslip p = new Payslip();
            p.setRun(run);
            p.setEmployee(e);
            p.setBasic(r.basic());
            p.setHousing(r.housing());
            p.setOtherAllowances(r.otherAllowances());
            p.setGross(r.gross());
            p.setUnpaidLeaveDays(r.unpaidDays());
            p.setUnpaidDeduction(r.unpaidDeduction());
            p.setIncomeTax(r.incomeTax());
            p.setProvidentFund(r.providentFund());
            p.setNet(r.net());
            run.getPayslips().add(p);
            gross = gross.add(r.gross());
            deductions = deductions.add(r.unpaidDeduction()).add(r.withholdings());
            net = net.add(r.net());
        }
        run.setGross(gross);
        run.setDeductions(deductions);
        run.setNet(net);
    }

    private static void requireDraft(PayrollRun run) {
        if (run.getStatus() != PayrollStatus.DRAFT) {
            throw new BusinessException("Payroll " + run.getPeriod() + " is already posted and cannot be changed");
        }
    }

    private PayrollRun find(Long id) {
        return runs.findById(id).orElseThrow(() -> new NotFoundException("PayrollRun", id));
    }

    static PayrollRunSummary summary(PayrollRun r) {
        return new PayrollRunSummary(r.getId(), r.getNumber(), r.getPeriod(), r.getStatus(), r.getPayslips().size(),
                r.getGross(), r.getDeductions(), r.getNet(), r.getPayDate(), r.getJournalEntryId(), r.getCreatedBy(),
                r.getPostedBy(), r.getPostedAt());
    }

    static PayslipView view(Payslip p) {
        Employee e = p.getEmployee();
        return new PayslipView(p.getId(), e.getId(), e.getCode(), e.getFullName(),
                e.getDepartment() == null ? null : e.getDepartment().getName(), p.getBasic(), p.getHousing(),
                p.getOtherAllowances(), p.getGross(), p.getUnpaidLeaveDays(), p.getUnpaidDeduction(), p.getIncomeTax(),
                p.getProvidentFund(), p.getNet());
    }
}
