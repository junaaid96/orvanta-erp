package com.orvanta.erp.hr;

import com.orvanta.erp.common.Csv;
import com.orvanta.erp.common.PageResponse;
import com.orvanta.erp.hr.HrDtos.*;
import com.orvanta.erp.hr.HrEnums.EmployeeStatus;
import com.orvanta.erp.hr.HrEnums.LeaveStatus;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@Tag(name = "HR & Payroll")
@RestController
@RequestMapping("/api/hr")
class HrController {
    private static final String HR = "hasAnyRole('ADMIN','MANAGER','ACCOUNTANT')";
    private static final String HR_EDIT = "hasAnyRole('ADMIN','MANAGER')";
    private static final String PAYROLL = "hasAnyRole('ADMIN','ACCOUNTANT')";

    private final EmployeeService employees;
    private final LeaveService leave;
    private final PayrollService payroll;

    HrController(EmployeeService employees, LeaveService leave, PayrollService payroll) {
        this.employees = employees;
        this.leave = leave;
        this.payroll = payroll;
    }

    @GetMapping("/departments")
    List<DepartmentView> departments() {
        return employees.departments();
    }

    @PostMapping("/departments")
    @PreAuthorize(HR_EDIT)
    @ResponseStatus(HttpStatus.CREATED)
    DepartmentView createDepartment(@Valid @RequestBody DepartmentRequest req) {
        return employees.createDepartment(req);
    }

    @GetMapping("/employees")
    @PreAuthorize(HR)
    PageResponse<EmployeeView> employees(@RequestParam(defaultValue = "") String q, @RequestParam(required = false) Long departmentId,
                                         @RequestParam(required = false) EmployeeStatus status,
                                         @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "25") int size) {
        return employees.search(q, departmentId, status, page, size);
    }

    @GetMapping("/employees/options")
    List<Map<String, Object>> employeeOptions() {
        return employees.options();
    }

    @GetMapping("/employees/{id}")
    @PreAuthorize(HR)
    EmployeeView employee(@PathVariable Long id) {
        return employees.get(id);
    }

    @GetMapping("/employees/{id}/leave-balances")
    @PreAuthorize(HR)
    List<LeaveBalance> balances(@PathVariable Long id, @RequestParam(required = false) Integer year) {
        return leave.balances(id, year == null ? java.time.LocalDate.now().getYear() : year);
    }

    @PostMapping("/employees")
    @PreAuthorize(HR_EDIT)
    @ResponseStatus(HttpStatus.CREATED)
    EmployeeView create(@Valid @RequestBody EmployeeRequest req) {
        return employees.create(req);
    }

    @PutMapping("/employees/{id}")
    @PreAuthorize(HR_EDIT)
    EmployeeView update(@PathVariable Long id, @Valid @RequestBody EmployeeRequest req) {
        return employees.update(id, req);
    }

    @GetMapping("/me")
    MyHr me() {
        return leave.me();
    }

    @GetMapping("/leave")
    PageResponse<LeaveView> leave(@RequestParam(name = "employeeId", required = false) Long employeeId,
                                  @RequestParam(name = "status", required = false) LeaveStatus status,
                                  @RequestParam(name = "mine", defaultValue = "false") boolean mine,
                                  @RequestParam(name = "page", defaultValue = "0") int page,
                                  @RequestParam(name = "size", defaultValue = "25") int size) {
        return leave.search(employeeId, status, mine, page, size);
    }

    @PostMapping("/leave")
    @ResponseStatus(HttpStatus.CREATED)
    LeaveView requestLeave(@Valid @RequestBody LeaveRequestDto req) {
        return leave.request(req);
    }

    @PostMapping("/leave/{id}/approve")
    @PreAuthorize(HR_EDIT)
    LeaveView approve(@PathVariable Long id) {
        return leave.decide(id, true);
    }

    @PostMapping("/leave/{id}/reject")
    @PreAuthorize(HR_EDIT)
    LeaveView reject(@PathVariable Long id) {
        return leave.decide(id, false);
    }

    @PostMapping("/leave/{id}/cancel")
    LeaveView cancel(@PathVariable Long id) {
        return leave.cancel(id);
    }

    @GetMapping("/payroll")
    @PreAuthorize(PAYROLL)
    List<PayrollRunSummary> runs() {
        return payroll.list();
    }

    @GetMapping("/payroll/{id}")
    @PreAuthorize(PAYROLL)
    PayrollRunView run(@PathVariable Long id) {
        return payroll.get(id);
    }

    @GetMapping("/payroll/{id}/export")
    @PreAuthorize(PAYROLL)
    ResponseEntity<byte[]> export(@PathVariable Long id) {
        PayrollRunView v = payroll.get(id);
        return Csv.download("payroll-" + v.run().period() + ".csv",
                List.of("Code", "Employee", "Department", "Basic", "Housing", "Other", "Gross", "Unpaid days", "Unpaid deduction",
                        "Income tax", "Provident fund", "Net"),
                v.payslips(), p -> List.of(p.employeeCode(), p.employeeName(), p.departmentName() == null ? "" : p.departmentName(),
                        p.basic(), p.housing(), p.otherAllowances(), p.gross(), p.unpaidLeaveDays(), p.unpaidDeduction(),
                        p.incomeTax(), p.providentFund(), p.net()));
    }

    @PostMapping("/payroll")
    @PreAuthorize(PAYROLL)
    @ResponseStatus(HttpStatus.CREATED)
    PayrollRunView generate(@Valid @RequestBody CreateRunRequest req) {
        return payroll.generate(req.period());
    }

    @PostMapping("/payroll/{id}/recalculate")
    @PreAuthorize(PAYROLL)
    PayrollRunView recalculate(@PathVariable Long id) {
        return payroll.recalculate(id);
    }

    @PostMapping("/payroll/{id}/post")
    @PreAuthorize(PAYROLL)
    PayrollRunView post(@PathVariable Long id, @RequestBody(required = false) PostRunRequest req) {
        return payroll.post(id, req == null ? null : req.payDate());
    }

    @DeleteMapping("/payroll/{id}")
    @PreAuthorize(PAYROLL)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void delete(@PathVariable Long id) {
        payroll.delete(id);
    }
}
