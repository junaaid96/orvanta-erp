package com.orvanta.erp.flows;

import static org.assertj.core.api.Assertions.assertThat;

import com.orvanta.erp.accounting.ReportService;
import com.orvanta.erp.audit.AuditService;
import com.orvanta.erp.insights.AnomalyService;
import com.orvanta.erp.insights.CashFlowService;
import com.orvanta.erp.sales.SalesOrderRepository;
import com.orvanta.erp.support.IntegrationTest;
import java.sql.Connection;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** Runs the full demo seeder against its own fresh database and checks that the books still balance. */
@SpringBootTest(properties = "app.seed.enabled=true")
@ActiveProfiles("test")
@WithMockUser(roles = "ADMIN")
class DemoSeedIT {

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registry) throws Exception {
        try (Connection c = IntegrationTest.POSTGRES.getPostgresDatabase().getConnection()) {
            c.createStatement().execute("DROP DATABASE IF EXISTS seeded");
            c.createStatement().execute("CREATE DATABASE seeded");
        }
        registry.add("spring.datasource.url", () -> IntegrationTest.POSTGRES.getJdbcUrl("postgres", "seeded"));
        registry.add("spring.datasource.username", () -> "postgres");
        registry.add("spring.datasource.password", () -> "");
    }

    @Autowired ReportService reports;
    @Autowired AuditService audit;
    @Autowired SalesOrderRepository orders;
    @Autowired AnomalyService anomalies;
    @Autowired CashFlowService cashFlow;
    @Autowired org.springframework.jdbc.core.simple.JdbcClient jdbc;

    private long count(String sql) {
        return jdbc.sql(sql).query(Long.class).single();
    }

    @Test
    void seededCompanyIsConsistent() {
        assertThat(orders.count()).isGreaterThan(100);
        assertThat(reports.trialBalance(LocalDate.now()).balanced()).isTrue();
        assertThat(reports.balanceSheet(LocalDate.now()).balanced()).isTrue();
        assertThat(audit.verify().valid()).isTrue();
        assertThat(anomalies.scan(90).anomalies()).extracting(a -> a.kind()).contains("POSSIBLE_DUPLICATE", "EXPENSE_OUTLIER");
        assertThat(cashFlow.forecast(8).weeks()).hasSize(8);
        // People & projects
        assertThat(count("SELECT COUNT(*) FROM employees")).isEqualTo(12);
        assertThat(count("SELECT COUNT(*) FROM employees WHERE user_id IS NOT NULL")).isEqualTo(5);
        assertThat(count("SELECT COUNT(*) FROM payroll_runs WHERE status = 'POSTED'")).isEqualTo(6);
        assertThat(count("SELECT COUNT(*) FROM payroll_runs WHERE status = 'DRAFT'")).isEqualTo(1);
        assertThat(count("SELECT COUNT(*) FROM payslips WHERE unpaid_leave_days > 0")).isPositive();
        assertThat(count("SELECT COUNT(*) FROM leave_requests WHERE status = 'PENDING'")).isEqualTo(2);
        assertThat(count("SELECT COUNT(*) FROM projects")).isEqualTo(4);
        assertThat(count("SELECT COUNT(*) FROM project_tasks")).isEqualTo(13);
        assertThat(count("SELECT COUNT(*) FROM timesheets")).isGreaterThan(30);
        assertThat(count("SELECT COUNT(*) FROM expenses WHERE project_id IS NOT NULL")).isEqualTo(5);

        assertThat(count("SELECT COUNT(*) FROM pos_registers")).isEqualTo(3);
        assertThat(count("SELECT COUNT(*) FROM pos_sessions WHERE status = 'CLOSED'")).isGreaterThan(15);
        assertThat(count("SELECT COUNT(*) FROM pos_sessions WHERE status = 'OPEN'")).isZero();
        assertThat(count("SELECT COUNT(*) FROM pos_sales")).isGreaterThan(100);
        assertThat(count("SELECT COUNT(DISTINCT method) FROM pos_payments")).isEqualTo(3);
        assertThat(count("SELECT COUNT(*) FROM pos_refunds")).isPositive();
        assertThat(count("SELECT COUNT(*) FROM journal_entries WHERE source_type = 'POS_SALE'")).isEqualTo(count("SELECT COUNT(*) FROM pos_sales"));
        assertThat(count("SELECT COUNT(*) FROM users WHERE role = 'CASHIER'")).isEqualTo(1);
    }
}
