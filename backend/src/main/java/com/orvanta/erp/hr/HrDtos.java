package com.orvanta.erp.hr;

import com.orvanta.erp.hr.HrEnums.EmployeeStatus;
import com.orvanta.erp.hr.HrEnums.LeaveStatus;
import com.orvanta.erp.hr.HrEnums.LeaveType;
import com.orvanta.erp.hr.HrEnums.PayrollStatus;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class HrDtos {
    private HrDtos() {
    }

    public record DepartmentView(Long id, String code, String name, long headcount) {
    }

    public record DepartmentRequest(@NotBlank @Size(max = 20) String code, @NotBlank @Size(max = 120) String name) {
    }

    public record EmployeeView(Long id, String code, String fullName, String email, String phone, Long departmentId,
                               String departmentName, String jobTitle, LocalDate hireDate, BigDecimal baseSalary,
                               EmployeeStatus status, String bankAccount, String username, boolean onLeaveToday) {
    }

    public record EmployeeRequest(@NotBlank @Size(max = 20) String code, @NotBlank @Size(max = 120) String fullName,
                                  @Email @Size(max = 160) String email, @Size(max = 40) String phone, Long departmentId,
                                  @Size(max = 120) String jobTitle, @NotNull LocalDate hireDate,
                                  @NotNull @DecimalMin("0") BigDecimal baseSalary, @NotNull EmployeeStatus status,
                                  @Size(max = 60) String bankAccount) {
    }

    public record LeaveView(Long id, Long employeeId, String employeeName, String departmentName, LeaveType leaveType,
                            LocalDate startDate, LocalDate endDate, int days, String reason, LeaveStatus status,
                            String decidedBy, Instant decidedAt, String createdBy, Instant createdAt) {
    }

    public record LeaveRequestDto(Long employeeId, @NotNull LeaveType leaveType, @NotNull LocalDate startDate,
                                  @NotNull LocalDate endDate, @Size(max = 255) String reason) {
    }

    public record LeaveBalance(LeaveType type, int entitlement, int used, int pending, Integer remaining) {
    }

    public record MyHr(EmployeeView employee, List<LeaveBalance> balances) {
    }

    public record PayslipView(Long id, Long employeeId, String employeeCode, String employeeName, String departmentName,
                              BigDecimal basic, BigDecimal housing, BigDecimal otherAllowances, BigDecimal gross,
                              int unpaidLeaveDays, BigDecimal unpaidDeduction, BigDecimal incomeTax, BigDecimal providentFund,
                              BigDecimal net) {
    }

    public record PayrollRunSummary(Long id, String number, String period, PayrollStatus status, int employees,
                                    BigDecimal gross, BigDecimal deductions, BigDecimal net, LocalDate payDate,
                                    Long journalEntryId, String createdBy, String postedBy, Instant postedAt) {
    }

    public record PayrollRunView(PayrollRunSummary run, List<PayslipView> payslips) {
    }

    public record CreateRunRequest(@NotBlank @Pattern(regexp = "\\d{4}-(0[1-9]|1[0-2])", message = "must be yyyy-MM") String period) {
    }

    public record PostRunRequest(LocalDate payDate) {
    }
}
