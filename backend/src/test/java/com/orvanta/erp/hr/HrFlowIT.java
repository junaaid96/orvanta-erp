package com.orvanta.erp.hr;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.orvanta.erp.accounting.ReportService;
import com.orvanta.erp.common.BusinessException;
import com.orvanta.erp.hr.HrDtos.*;
import com.orvanta.erp.hr.HrEnums.EmployeeStatus;
import com.orvanta.erp.hr.HrEnums.LeaveStatus;
import com.orvanta.erp.hr.HrEnums.LeaveType;
import com.orvanta.erp.hr.HrEnums.PayrollStatus;
import com.orvanta.erp.security.Role;
import com.orvanta.erp.security.User;
import com.orvanta.erp.support.IntegrationTest;
import com.orvanta.erp.support.TestData;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

class HrFlowIT extends IntegrationTest {
    @Autowired EmployeeService employees;
    @Autowired LeaveService leave;
    @Autowired PayrollService payroll;
    @Autowired ReportService reports;
    @Autowired TestData data;
    @Autowired JdbcClient jdbc;

    private static void as(String user, String role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(user, null,
                List.of(new SimpleGrantedAuthority("ROLE_" + role))));
    }

    private EmployeeView hire(String salary, LocalDate hired) {
        String code = "E" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
        return employees.create(new EmployeeRequest(code, "Test " + code, null, null, null, "Analyst", hired,
                new BigDecimal(salary), EmployeeStatus.ACTIVE, null));
    }

    @Test
    void leaveRespectsEntitlementOverlapAndSegregationOfDuties() {
        as("hr-admin", "ADMIN");
        User mgrUser = data.user("mgr-" + UUID.randomUUID().toString().substring(0, 5), Role.MANAGER);
        EmployeeView e = hire("40000", LocalDate.now().minusYears(1));
        employees.linkUser(e.id(), mgrUser);
        int year = LocalDate.now().getYear();
        LocalDate start = LocalDate.of(year, 3, 2);

        as(mgrUser.getUsername(), "MANAGER");
        LeaveView mine = leave.request(new LeaveRequestDto(null, LeaveType.CASUAL, start, start.plusDays(1), "Errand"));
        assertThat(mine.days()).isEqualTo(2);
        assertThatThrownBy(() -> leave.decide(mine.id(), true)).hasMessageContaining("own leave");
        assertThatThrownBy(() -> leave.request(new LeaveRequestDto(null, LeaveType.ANNUAL, start.plusDays(1), start.plusDays(3), null)))
                .isInstanceOf(BusinessException.class).hasMessageContaining("overlap");
        assertThatThrownBy(() -> leave.request(new LeaveRequestDto(null, LeaveType.CASUAL, LocalDate.of(year, 6, 1),
                LocalDate.of(year, 6, 9), null))).hasMessageContaining("remain");

        as("someone-else", "MANAGER");
        assertThat(leave.decide(mine.id(), true).status()).isEqualTo(LeaveStatus.APPROVED);
        LeaveBalance casual = leave.balances(e.id(), year).stream().filter(b -> b.type() == LeaveType.CASUAL).findFirst().orElseThrow();
        assertThat(casual.used()).isEqualTo(2);
        assertThat(casual.remaining()).isEqualTo(8);
    }

    @Test
    void payrollDeductsUnpaidLeavePostsBalancedJournalAndLocks() {
        as("payroll-admin", "ADMIN");
        YearMonth period = YearMonth.of(2025, 1);
        EmployeeView e = hire("60000", LocalDate.of(2024, 6, 1));
        LeaveView unpaid = leave.request(new LeaveRequestDto(e.id(), LeaveType.UNPAID, period.atDay(6), period.atDay(8), "Personal"));
        as("approver", "MANAGER");
        leave.decide(unpaid.id(), true);
        as("payroll-admin", "ADMIN");

        PayrollRunView run = payroll.generate(period.toString());
        assertThat(run.run().status()).isEqualTo(PayrollStatus.DRAFT);
        PayslipView slip = run.payslips().stream().filter(p -> p.employeeId().equals(e.id())).findFirst().orElseThrow();
        assertThat(slip.unpaidLeaveDays()).isEqualTo(3);
        assertThat(slip.unpaidDeduction()).isEqualByComparingTo("6000");
        assertThatThrownBy(() -> payroll.generate(period.toString())).hasMessageContaining("already exists");

        PayrollRunView posted = payroll.post(run.run().id(), period.atEndOfMonth());
        assertThat(posted.run().status()).isEqualTo(PayrollStatus.POSTED);
        assertThat(posted.run().journalEntryId()).isNotNull();
        BigDecimal credited = jdbc.sql("SELECT SUM(credit) FROM journal_lines WHERE entry_id = :id")
                .param("id", posted.run().journalEntryId()).query(BigDecimal.class).single();
        assertThat(credited).isEqualByComparingTo(posted.run().net().add(posted.run().deductions())
                .subtract(posted.payslips().stream().map(PayslipView::unpaidDeduction).reduce(BigDecimal.ZERO, BigDecimal::add)));
        assertThat(reports.trialBalance(LocalDate.now()).balanced()).isTrue();
        assertThatThrownBy(() -> payroll.recalculate(run.run().id())).hasMessageContaining("already posted");
    }
}
