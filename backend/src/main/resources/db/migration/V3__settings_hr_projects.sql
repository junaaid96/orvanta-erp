-- ============================================================
-- Settings: company profile (single row) and currencies / FX
-- ============================================================
CREATE TABLE company_settings (
    id                      SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    name                    VARCHAR(160) NOT NULL,
    legal_name              VARCHAR(200),
    tax_id                  VARCHAR(60),
    email                   VARCHAR(160),
    phone                   VARCHAR(40),
    address                 VARCHAR(255),
    base_currency           VARCHAR(3)      NOT NULL DEFAULT 'BDT',
    fiscal_year_start_month SMALLINT     NOT NULL DEFAULT 1 CHECK (fiscal_year_start_month BETWEEN 1 AND 12),
    approval_threshold      NUMERIC(14, 2) NOT NULL DEFAULT 50000 CHECK (approval_threshold >= 0),
    updated_by              VARCHAR(60),
    updated_at              TIMESTAMPTZ  NOT NULL DEFAULT now()
);
INSERT INTO company_settings (id, name, legal_name, tax_id, email, phone, address)
VALUES (1, 'Orvanta Trading Co.', 'Orvanta Trading Company Ltd.', 'BIN-000123456-0101', 'hello@orvanta.dev', '+880 1700-000000',
        'House 12, Road 7, Gulshan-1, Dhaka 1212, Bangladesh');

CREATE TABLE currencies (
    code         VARCHAR(3) PRIMARY KEY,
    name         VARCHAR(60)    NOT NULL,
    symbol       VARCHAR(8)     NOT NULL,
    rate_to_base NUMERIC(18, 6) NOT NULL CHECK (rate_to_base > 0),
    is_base      BOOLEAN        NOT NULL DEFAULT FALSE,
    active       BOOLEAN        NOT NULL DEFAULT TRUE,
    updated_at   TIMESTAMPTZ    NOT NULL DEFAULT now()
);
-- rate_to_base = how many units of the base currency (BDT) one unit of this currency buys.
INSERT INTO currencies (code, name, symbol, rate_to_base, is_base) VALUES
('BDT', 'Bangladeshi Taka', '৳', 1, TRUE),
('USD', 'US Dollar', '$', 122.50, FALSE),
('EUR', 'Euro', '€', 133.20, FALSE),
('GBP', 'British Pound', '£', 155.80, FALSE),
('INR', 'Indian Rupee', '₹', 1.43, FALSE),
('AED', 'UAE Dirham', 'AED ', 33.35, FALSE);
CREATE UNIQUE INDEX currencies_single_base ON currencies (is_base) WHERE is_base;

-- ============================================================
-- HR & payroll
-- ============================================================
CREATE TABLE departments (
    id   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code VARCHAR(20)  NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL UNIQUE
);

CREATE TABLE employees (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code          VARCHAR(20)    NOT NULL UNIQUE,
    full_name     VARCHAR(120)   NOT NULL,
    email         VARCHAR(160),
    phone         VARCHAR(40),
    department_id BIGINT REFERENCES departments (id),
    job_title     VARCHAR(120),
    hire_date     DATE           NOT NULL,
    base_salary   NUMERIC(14, 2) NOT NULL CHECK (base_salary >= 0),
    status        VARCHAR(20)    NOT NULL DEFAULT 'ACTIVE',
    bank_account  VARCHAR(60),
    user_id       BIGINT UNIQUE REFERENCES users (id),
    created_at    TIMESTAMPTZ    NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ    NOT NULL DEFAULT now()
);
CREATE INDEX employees_department_idx ON employees (department_id);

CREATE TABLE leave_requests (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    employee_id BIGINT      NOT NULL REFERENCES employees (id),
    leave_type  VARCHAR(20) NOT NULL,
    start_date  DATE        NOT NULL,
    end_date    DATE        NOT NULL,
    days        INT         NOT NULL CHECK (days > 0),
    reason      VARCHAR(255),
    status      VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    decided_by  VARCHAR(60),
    decided_at  TIMESTAMPTZ,
    created_by  VARCHAR(60) NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (end_date >= start_date)
);
CREATE INDEX leave_requests_employee_idx ON leave_requests (employee_id, start_date);

CREATE TABLE payroll_runs (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    number           VARCHAR(30)    NOT NULL UNIQUE,
    period           VARCHAR(7)        NOT NULL UNIQUE,
    status           VARCHAR(20)    NOT NULL DEFAULT 'DRAFT',
    gross            NUMERIC(14, 2) NOT NULL DEFAULT 0,
    deductions       NUMERIC(14, 2) NOT NULL DEFAULT 0,
    net              NUMERIC(14, 2) NOT NULL DEFAULT 0,
    pay_date         DATE,
    journal_entry_id BIGINT REFERENCES journal_entries (id),
    created_by       VARCHAR(60)    NOT NULL,
    created_at       TIMESTAMPTZ    NOT NULL DEFAULT now(),
    posted_by        VARCHAR(60),
    posted_at        TIMESTAMPTZ
);

CREATE TABLE payslips (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    run_id            BIGINT         NOT NULL REFERENCES payroll_runs (id) ON DELETE CASCADE,
    employee_id       BIGINT         NOT NULL REFERENCES employees (id),
    basic             NUMERIC(14, 2) NOT NULL,
    housing           NUMERIC(14, 2) NOT NULL,
    other_allowances  NUMERIC(14, 2) NOT NULL,
    gross             NUMERIC(14, 2) NOT NULL,
    unpaid_leave_days INT            NOT NULL DEFAULT 0,
    unpaid_deduction  NUMERIC(14, 2) NOT NULL DEFAULT 0,
    income_tax        NUMERIC(14, 2) NOT NULL DEFAULT 0,
    provident_fund    NUMERIC(14, 2) NOT NULL DEFAULT 0,
    net               NUMERIC(14, 2) NOT NULL,
    UNIQUE (run_id, employee_id)
);

INSERT INTO accounts (code, name, type, description, system) VALUES
('2200', 'Payroll Withholdings Payable', 'LIABILITY', 'Income tax and provident fund withheld from salaries', TRUE);

-- ============================================================
-- Projects, tasks and timesheets
-- ============================================================
CREATE TABLE projects (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code                VARCHAR(20)    NOT NULL UNIQUE,
    name                VARCHAR(160)   NOT NULL,
    description         VARCHAR(500),
    customer_id         BIGINT REFERENCES customers (id),
    manager_employee_id BIGINT REFERENCES employees (id),
    status              VARCHAR(20)    NOT NULL DEFAULT 'PLANNED',
    start_date          DATE,
    end_date            DATE,
    budget              NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (budget >= 0),
    version             BIGINT         NOT NULL DEFAULT 0,
    created_at          TIMESTAMPTZ    NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ    NOT NULL DEFAULT now()
);

CREATE TABLE project_tasks (
    id                   BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id           BIGINT       NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    title                VARCHAR(200) NOT NULL,
    description          VARCHAR(1000),
    assignee_employee_id BIGINT REFERENCES employees (id),
    status               VARCHAR(20)  NOT NULL DEFAULT 'TODO',
    priority             VARCHAR(10)  NOT NULL DEFAULT 'MEDIUM',
    due_date             DATE,
    estimate_hours       NUMERIC(6, 2),
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at           TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX project_tasks_project_idx ON project_tasks (project_id, status);

CREATE TABLE timesheets (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    project_id  BIGINT       NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    task_id     BIGINT REFERENCES project_tasks (id) ON DELETE SET NULL,
    employee_id BIGINT       NOT NULL REFERENCES employees (id),
    work_date   DATE         NOT NULL,
    hours       NUMERIC(5, 2) NOT NULL CHECK (hours > 0 AND hours <= 24),
    note        VARCHAR(255),
    created_by  VARCHAR(60)  NOT NULL,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX timesheets_project_idx ON timesheets (project_id, work_date);

ALTER TABLE expenses ADD COLUMN project_id BIGINT REFERENCES projects (id);
CREATE INDEX expenses_project_idx ON expenses (project_id);
