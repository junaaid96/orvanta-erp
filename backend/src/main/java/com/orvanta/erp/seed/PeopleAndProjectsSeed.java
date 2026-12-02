package com.orvanta.erp.seed;

import com.orvanta.erp.accounting.AccountingDtos.ExpenseRequest;
import com.orvanta.erp.accounting.ExpenseCategory;
import com.orvanta.erp.accounting.ExpenseService;
import com.orvanta.erp.accounting.PaymentMethod;
import com.orvanta.erp.hr.EmployeeService;
import com.orvanta.erp.hr.HrDtos.DepartmentRequest;
import com.orvanta.erp.hr.HrDtos.EmployeeRequest;
import com.orvanta.erp.hr.HrDtos.EmployeeView;
import com.orvanta.erp.hr.HrDtos.LeaveRequestDto;
import com.orvanta.erp.hr.HrEnums.EmployeeStatus;
import com.orvanta.erp.hr.HrEnums.LeaveType;
import com.orvanta.erp.hr.LeaveService;
import com.orvanta.erp.hr.PayrollService;
import com.orvanta.erp.partners.Customer;
import com.orvanta.erp.projects.Project;
import com.orvanta.erp.projects.ProjectDtos.ProjectRequest;
import com.orvanta.erp.projects.ProjectDtos.TaskRequest;
import com.orvanta.erp.projects.ProjectDtos.TaskView;
import com.orvanta.erp.projects.ProjectDtos.TimesheetRequest;
import com.orvanta.erp.projects.ProjectService;
import com.orvanta.erp.projects.ProjectTask;
import com.orvanta.erp.security.User;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.function.Consumer;
import org.springframework.stereotype.Component;

/** Seeds departments, employees, leave, payroll history and projects through the public services (so rules apply). */
@Component
class PeopleAndProjectsSeed {
    private final EmployeeService employees;
    private final LeaveService leave;
    private final PayrollService payroll;
    private final ProjectService projects;
    private final ExpenseService expenses;
    private final Random rnd = new Random(7);

    PeopleAndProjectsSeed(EmployeeService employees, LeaveService leave, PayrollService payroll, ProjectService projects,
                          ExpenseService expenses) {
        this.employees = employees;
        this.leave = leave;
        this.payroll = payroll;
        this.projects = projects;
        this.expenses = expenses;
    }

    /** @param step runs each unit in its own transaction (failures are skipped, not fatal) */
    void seed(LocalDate today, Map<String, User> users, List<Customer> customers, Consumer<Runnable> step) {
        Map<String, Long> dept = new HashMap<>();
        Map<String, Long> emp = new HashMap<>();
        step.accept(() -> {
            for (String[] d : new String[][]{{"MGMT", "Management"}, {"OPS", "Operations & Warehouse"}, {"FIN", "Finance"},
                    {"SALES", "Sales & Customer Success"}, {"HR", "People & Culture"}, {"IT", "Technology"}}) {
                dept.put(d[0], employees.createDepartment(new DepartmentRequest(d[0], d[1])).id());
            }
        });
        Object[][] staff = {
                {"EMP-001", "Junaid Islam", "MGMT", "Chief Executive Officer", 80000, 900, "admin"},
                {"EMP-002", "Nadia Chowdhury", "OPS", "Operations Manager", 65000, 820, "manager"},
                {"EMP-003", "Farhan Ahmed", "FIN", "Finance Lead", 48000, 760, "accountant"},
                {"EMP-004", "Tasnim Hossain", "SALES", "Senior Sales Executive", 32000, 700, "sales"},
                {"EMP-005", "Rakib Hasan", "OPS", "Warehouse Supervisor", 26000, 640, "warehouse"},
                {"EMP-006", "Sabbir Rahman", "SALES", "Sales Executive", 26000, 520, null},
                {"EMP-007", "Mim Akter", "SALES", "Customer Success Associate", 24000, 480, null},
                {"EMP-008", "Arif Hossain", "OPS", "Inventory Clerk", 18000, 430, null},
                {"EMP-009", "Shirin Sultana", "FIN", "Accounts Officer", 24000, 400, null},
                {"EMP-010", "Lamia Haque", "HR", "HR Officer", 28000, 380, null},
                {"EMP-011", "Tanvir Alam", "IT", "Software Engineer", 45000, 350, null},
                {"EMP-012", "Rumana Parvin", "IT", "Project Coordinator", 30000, 75, null},
        };
        for (Object[] s : staff) {
            step.accept(() -> {
                String code = (String) s[0];
                String name = (String) s[1];
                EmployeeView v = employees.create(new EmployeeRequest(code, name,
                        name.toLowerCase().replace(' ', '.') + "@orvanta.dev", "+8801" + (700000000 + rnd.nextInt(99999999)),
                        dept.get((String) s[2]), (String) s[3], today.minusDays((Integer) s[5]),
                        BigDecimal.valueOf((Integer) s[4]), (Integer) s[5] < 90 ? EmployeeStatus.PROBATION : EmployeeStatus.ACTIVE,
                        "BRAC-" + (1500000000L + rnd.nextInt(99999999))));
                emp.put(code, v.id());
                if (s[6] != null && users.containsKey((String) s[6])) {
                    employees.linkUser(v.id(), users.get((String) s[6]));
                }
            });
        }
        if (emp.size() < 10) {
            return;
        }
        // Leave history: approved, an unpaid stretch (shows a payroll deduction), someone on leave today, pending requests.
        YearMonth last = YearMonth.from(today).minusMonths(1);
        leaveAndDecide(step, emp.get("EMP-004"), LeaveType.ANNUAL, today.minusDays(70), today.minusDays(66), "Family wedding", true);
        leaveAndDecide(step, emp.get("EMP-007"), LeaveType.SICK, today.minusDays(33), today.minusDays(32), "Fever", true);
        leaveAndDecide(step, emp.get("EMP-008"), LeaveType.UNPAID, last.atDay(10), last.atDay(12), "Personal matters", true);
        leaveAndDecide(step, emp.get("EMP-010"), LeaveType.CASUAL, today.minusDays(1), today.plusDays(1), "Moving house", true);
        leaveAndDecide(step, emp.get("EMP-009"), LeaveType.ANNUAL, today.minusDays(20), today.minusDays(18), "Trip abroad", false);
        leaveAndDecide(step, emp.get("EMP-006"), LeaveType.ANNUAL, today.plusDays(7), today.plusDays(10), "Eid holidays with family", null);
        leaveAndDecide(step, emp.get("EMP-011"), LeaveType.CASUAL, today.plusDays(3), today.plusDays(3), "Bank appointment", null);

        // Payroll history: six posted months and a draft for the current one.
        for (int m = 6; m >= 1; m--) {
            YearMonth ym = YearMonth.from(today).minusMonths(m);
            step.accept(() -> {
                var run = payroll.generate(ym.toString());
                payroll.post(run.run().id(), ym.atEndOfMonth());
            });
        }
        step.accept(() -> payroll.generate(YearMonth.from(today).toString()));

        // Projects with kanban boards, timesheets and tagged expenses.
        Customer big = customers.getFirst();
        Long erp = project(step, new ProjectRequest("PRJ-101", "Dhaka Fresh ERP rollout",
                "Implement inventory, invoicing and reporting for Dhaka Fresh's 4 outlets.", big.getId(), emp.get("EMP-002"),
                Project.Status.ACTIVE, today.minusDays(84), today.plusDays(40), new BigDecimal("650000")));
        Long depot = project(step, new ProjectRequest("PRJ-102", "Chattogram depot fit-out",
                "Racking, barcode labelling and a cold-room for the new Chattogram depot.", null, emp.get("EMP-005"),
                Project.Status.ACTIVE, today.minusDays(60), today.plusDays(12), new BigDecimal("320000")));
        Long crm = project(step, new ProjectRequest("PRJ-103", "Corporate accounts programme",
                "Tiered pricing and quarterly business reviews for top-20 customers.", customers.size() > 1 ? customers.get(1).getId() : null,
                emp.get("EMP-004"), Project.Status.PLANNED, today.plusDays(10), today.plusDays(100), new BigDecimal("180000")));
        Long audit = project(step, new ProjectRequest("PRJ-100", "Mid-year stock audit",
                "Full cycle count across all warehouses with variance sign-off.", null, emp.get("EMP-003"),
                Project.Status.COMPLETED, today.minusDays(140), today.minusDays(120), new BigDecimal("90000")));

        Map<String, Long> tasks = new HashMap<>();
        Object[][] board = {
                {erp, "Requirements workshop", "DONE", "HIGH", "EMP-002", -70},
                {erp, "Data migration of 1,200 SKUs", "DONE", "HIGH", "EMP-011", -40},
                {erp, "Configure invoice templates", "REVIEW", "MEDIUM", "EMP-011", 5},
                {erp, "Staff training (4 outlets)", "IN_PROGRESS", "MEDIUM", "EMP-012", 15},
                {erp, "Go-live checklist", "TODO", "HIGH", "EMP-002", 35},
                {erp, "Post go-live support plan", "TODO", "LOW", "EMP-012", 40},
                {depot, "Install pallet racking", "DONE", "HIGH", "EMP-005", -30},
                {depot, "Print barcode bin labels", "IN_PROGRESS", "MEDIUM", "EMP-008", -2},
                {depot, "Cold-room commissioning", "TODO", "HIGH", "EMP-005", 10},
                {crm, "Shortlist top-20 accounts", "TODO", "MEDIUM", "EMP-006", 15},
                {crm, "Draft tiered price list", "TODO", "MEDIUM", "EMP-004", 25},
                {audit, "Count main warehouse", "DONE", "HIGH", "EMP-008", -125},
                {audit, "Variance sign-off", "DONE", "MEDIUM", "EMP-003", -121},
        };
        for (Object[] t : board) {
            if (t[0] == null) {
                continue;
            }
            step.accept(() -> {
                TaskView v = projects.addTask((Long) t[0], new TaskRequest((String) t[1], null, emp.get((String) t[4]),
                        ProjectTask.Status.valueOf((String) t[2]), ProjectTask.Priority.valueOf((String) t[3]),
                        today.plusDays((Integer) t[5]), BigDecimal.valueOf(8 + rnd.nextInt(24))));
                tasks.put((String) t[1], v.id());
            });
        }
        // Timesheets (logged while the projects were open).
        timesheets(step, today, erp, List.of(emp.get("EMP-002"), emp.get("EMP-011"), emp.get("EMP-012")), 12,
                List.of(tasks.get("Data migration of 1,200 SKUs"), tasks.get("Configure invoice templates"), tasks.get("Staff training (4 outlets)")));
        timesheets(step, today, depot, List.of(emp.get("EMP-005"), emp.get("EMP-008")), 8,
                List.of(tasks.get("Install pallet racking"), tasks.get("Print barcode bin labels")));
        // Tagged project expenses.
        expense(step, today, ExpenseCategory.SOFTWARE, "Dhaka Fresh: POS licences (4 outlets)", today.minusDays(50), 96000, erp);
        expense(step, today, ExpenseCategory.TRAVEL, "Dhaka Fresh: on-site training travel", today.minusDays(12), 18500, erp);
        expense(step, today, ExpenseCategory.MAINTENANCE, "Chattogram depot: pallet racking install", today.minusDays(35), 168000, depot);
        expense(step, today, ExpenseCategory.OFFICE_SUPPLIES, "Chattogram depot: label printer & rolls", today.minusDays(8), 42500, depot);
        expense(step, today, ExpenseCategory.OTHER, "Stock audit: temporary counters", today.minusDays(122), 36000, audit);
    }

    private void leaveAndDecide(Consumer<Runnable> step, Long employeeId, LeaveType type, LocalDate from, LocalDate to,
                                String reason, Boolean approve) {
        if (employeeId == null) {
            return;
        }
        step.accept(() -> {
            var l = leave.request(new LeaveRequestDto(employeeId, type, from, to, reason));
            if (approve != null) {
                leave.decide(l.id(), approve);
            }
        });
    }

    private Long project(Consumer<Runnable> step, ProjectRequest req) {
        Long[] id = new Long[1];
        // create as PLANNED/ACTIVE first so timesheets can be logged, closed projects are closed at the end
        step.accept(() -> id[0] = projects.create(req).id());
        return id[0];
    }

    private void timesheets(Consumer<Runnable> step, LocalDate today, Long projectId, List<Long> people, int weeks, List<Long> taskIds) {
        if (projectId == null) {
            return;
        }
        step.accept(() -> {
            for (int w = weeks; w >= 0; w--) {
                for (Long person : people) {
                    if (person == null) {
                        continue;
                    }
                    LocalDate day = today.minusWeeks(w).minusDays(rnd.nextInt(4));
                    if (day.isAfter(today)) {
                        continue;
                    }
                    Long task = taskIds.get(rnd.nextInt(taskIds.size()));
                    projects.logTime(projectId, new TimesheetRequest(person, task, day,
                            BigDecimal.valueOf(2 + rnd.nextInt(6)), "Weekly work on project"));
                }
            }
        });
    }

    private void expense(Consumer<Runnable> step, LocalDate today, ExpenseCategory category, String description, LocalDate date,
                         long amount, Long projectId) {
        if (date.isAfter(today)) {
            return;
        }
        step.accept(() -> expenses.record(new ExpenseRequest(category, description, null, date, BigDecimal.valueOf(amount),
                PaymentMethod.BANK_TRANSFER, projectId)));
    }
}
