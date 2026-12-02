package com.orvanta.erp.projects;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.orvanta.erp.accounting.AccountingDtos.ExpenseRequest;
import com.orvanta.erp.accounting.ExpenseCategory;
import com.orvanta.erp.accounting.ExpenseService;
import com.orvanta.erp.accounting.PaymentMethod;
import com.orvanta.erp.hr.EmployeeService;
import com.orvanta.erp.hr.HrDtos.EmployeeRequest;
import com.orvanta.erp.hr.HrEnums.EmployeeStatus;
import com.orvanta.erp.projects.ProjectDtos.*;
import com.orvanta.erp.support.IntegrationTest;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

class ProjectFlowIT extends IntegrationTest {
    @Autowired ProjectService projects;
    @Autowired EmployeeService employees;
    @Autowired ExpenseService expenses;

    @Test
    void budgetVsActualCombinesLabourAndTaggedExpenses() {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("pm", null,
                List.of(new SimpleGrantedAuthority("ROLE_MANAGER"))));
        String suffix = UUID.randomUUID().toString().substring(0, 5).toUpperCase();
        Long dev = employees.create(new EmployeeRequest("D" + suffix, "Dev " + suffix, null, null, null, "Engineer",
                LocalDate.now().minusYears(1), new BigDecimal("88000"), EmployeeStatus.ACTIVE, null)).id();
        ProjectSummary p = projects.create(new ProjectRequest("P" + suffix, "Website " + suffix, null, null, dev,
                Project.Status.ACTIVE, LocalDate.now().minusDays(10), LocalDate.now().plusDays(30), new BigDecimal("20000")));

        TaskView t1 = projects.addTask(p.id(), new TaskRequest("Design", null, dev, null, ProjectTask.Priority.HIGH, null, null));
        projects.addTask(p.id(), new TaskRequest("Build", null, dev, null, null, null, null));
        projects.moveTask(t1.id(), ProjectTask.Status.DONE);
        // 88,000 / 176 = 500 per hour -> 10h = 5,000
        projects.logTime(p.id(), new TimesheetRequest(dev, t1.id(), LocalDate.now(), new BigDecimal("10"), "Wireframes"));
        expenses.record(new ExpenseRequest(ExpenseCategory.SOFTWARE, "Design tool", null, LocalDate.now(), new BigDecimal("3000"),
                PaymentMethod.CARD, p.id()));

        ProjectDetail d = projects.get(p.id());
        assertThat(d.summary().labourCost()).isEqualByComparingTo("5000");
        assertThat(d.summary().expenseCost()).isEqualByComparingTo("3000");
        assertThat(d.summary().actualCost()).isEqualByComparingTo("8000");
        assertThat(d.summary().budgetUsedPct()).isEqualTo(40);
        assertThat(d.summary().progressPct()).isEqualTo(50);
        assertThat(d.summary().health()).isEqualTo(Health.ON_TRACK);
        assertThat(d.tasks()).hasSize(2);
        assertThat(d.expenses()).singleElement().extracting(ProjectExpense::amount).isEqualTo(new BigDecimal("3000.00"));

        expenses.record(new ExpenseRequest(ExpenseCategory.OTHER, "Overrun", null, LocalDate.now(), new BigDecimal("15000"),
                PaymentMethod.CASH, p.id()));
        assertThat(projects.get(p.id()).summary().health()).isEqualTo(Health.OVER_BUDGET);
        assertThatThrownBy(() -> projects.logTime(p.id(), new TimesheetRequest(dev, null, LocalDate.now().plusDays(2),
                BigDecimal.ONE, null))).hasMessageContaining("future");
    }
}
