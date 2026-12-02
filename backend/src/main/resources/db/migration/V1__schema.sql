-- Orvanta ERP core schema
CREATE TABLE users (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username        VARCHAR(60)  NOT NULL UNIQUE,
    full_name       VARCHAR(120) NOT NULL,
    email           VARCHAR(160) NOT NULL UNIQUE,
    password_hash   VARCHAR(200) NOT NULL,
    role            VARCHAR(20)  NOT NULL,
    active          BOOLEAN      NOT NULL DEFAULT TRUE,
    last_login_at   TIMESTAMPTZ,
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE document_sequences (
    prefix      VARCHAR(10) PRIMARY KEY,
    next_value  BIGINT NOT NULL DEFAULT 1
);

CREATE TABLE categories (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name        VARCHAR(80) NOT NULL UNIQUE,
    description VARCHAR(255)
);

CREATE TABLE warehouses (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code        VARCHAR(20)  NOT NULL UNIQUE,
    name        VARCHAR(120) NOT NULL,
    location    VARCHAR(200),
    active      BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE suppliers (
    id                  BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code                VARCHAR(20)  NOT NULL UNIQUE,
    name                VARCHAR(160) NOT NULL,
    contact_person      VARCHAR(120),
    email               VARCHAR(160),
    phone               VARCHAR(40),
    address             VARCHAR(255),
    city                VARCHAR(80),
    payment_terms_days  INT NOT NULL DEFAULT 30,
    lead_time_days      INT NOT NULL DEFAULT 7,
    active              BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE products (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sku             VARCHAR(40)  NOT NULL UNIQUE,
    barcode         VARCHAR(64)  UNIQUE,
    name            VARCHAR(160) NOT NULL,
    description     VARCHAR(500),
    category_id     BIGINT REFERENCES categories(id),
    preferred_supplier_id BIGINT REFERENCES suppliers(id),
    unit            VARCHAR(20)  NOT NULL DEFAULT 'pcs',
    cost_price      NUMERIC(15,2) NOT NULL DEFAULT 0,
    sale_price      NUMERIC(15,2) NOT NULL DEFAULT 0,
    tax_rate        NUMERIC(5,2)  NOT NULL DEFAULT 0,
    reorder_level   INT NOT NULL DEFAULT 0,
    reorder_qty     INT NOT NULL DEFAULT 0,
    active          BOOLEAN NOT NULL DEFAULT TRUE,
    version         BIGINT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE stock_levels (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id      BIGINT NOT NULL REFERENCES products(id),
    warehouse_id    BIGINT NOT NULL REFERENCES warehouses(id),
    quantity        INT NOT NULL DEFAULT 0,
    version         BIGINT NOT NULL DEFAULT 0,
    UNIQUE (product_id, warehouse_id)
);

CREATE TABLE stock_movements (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    product_id      BIGINT NOT NULL REFERENCES products(id),
    warehouse_id    BIGINT NOT NULL REFERENCES warehouses(id),
    type            VARCHAR(20) NOT NULL,
    quantity        INT NOT NULL,
    unit_cost       NUMERIC(15,2) NOT NULL DEFAULT 0,
    reference_type  VARCHAR(30),
    reference_no    VARCHAR(40),
    note            VARCHAR(255),
    movement_date   DATE NOT NULL,
    created_by      VARCHAR(60),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_stock_movements_product ON stock_movements(product_id, movement_date);

CREATE TABLE customers (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code            VARCHAR(20)  NOT NULL UNIQUE,
    name            VARCHAR(160) NOT NULL,
    type            VARCHAR(20)  NOT NULL DEFAULT 'RETAIL',
    contact_person  VARCHAR(120),
    email           VARCHAR(160),
    phone           VARCHAR(40),
    address         VARCHAR(255),
    city            VARCHAR(80),
    region          VARCHAR(80),
    credit_limit    NUMERIC(15,2) NOT NULL DEFAULT 0,
    payment_terms_days INT NOT NULL DEFAULT 30,
    sales_rep_id    BIGINT REFERENCES users(id),
    active          BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE sales_orders (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    number          VARCHAR(30) NOT NULL UNIQUE,
    customer_id     BIGINT NOT NULL REFERENCES customers(id),
    warehouse_id    BIGINT NOT NULL REFERENCES warehouses(id),
    order_date      DATE NOT NULL,
    expected_date   DATE,
    status          VARCHAR(20) NOT NULL,
    subtotal        NUMERIC(15,2) NOT NULL DEFAULT 0,
    discount        NUMERIC(15,2) NOT NULL DEFAULT 0,
    tax             NUMERIC(15,2) NOT NULL DEFAULT 0,
    total           NUMERIC(15,2) NOT NULL DEFAULT 0,
    notes           VARCHAR(500),
    created_by      VARCHAR(60),
    version         BIGINT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_sales_orders_status ON sales_orders(status);
CREATE INDEX idx_sales_orders_customer ON sales_orders(customer_id);

CREATE TABLE sales_order_lines (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id        BIGINT NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
    product_id      BIGINT NOT NULL REFERENCES products(id),
    quantity        INT NOT NULL,
    unit_price      NUMERIC(15,2) NOT NULL,
    discount_pct    NUMERIC(5,2) NOT NULL DEFAULT 0,
    tax_rate        NUMERIC(5,2) NOT NULL DEFAULT 0,
    line_total      NUMERIC(15,2) NOT NULL
);

CREATE TABLE invoices (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    number          VARCHAR(30) NOT NULL UNIQUE,
    sales_order_id  BIGINT REFERENCES sales_orders(id),
    customer_id     BIGINT NOT NULL REFERENCES customers(id),
    issue_date      DATE NOT NULL,
    due_date        DATE NOT NULL,
    subtotal        NUMERIC(15,2) NOT NULL,
    tax             NUMERIC(15,2) NOT NULL,
    total           NUMERIC(15,2) NOT NULL,
    amount_paid     NUMERIC(15,2) NOT NULL DEFAULT 0,
    amount_credited NUMERIC(15,2) NOT NULL DEFAULT 0,
    status          VARCHAR(20) NOT NULL,
    version         BIGINT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_invoices_status ON invoices(status, due_date);

CREATE TABLE customer_payments (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    number          VARCHAR(30) NOT NULL UNIQUE,
    invoice_id      BIGINT NOT NULL REFERENCES invoices(id),
    customer_id     BIGINT NOT NULL REFERENCES customers(id),
    payment_date    DATE NOT NULL,
    amount          NUMERIC(15,2) NOT NULL,
    method          VARCHAR(20) NOT NULL,
    reference       VARCHAR(80),
    created_by      VARCHAR(60),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE sales_returns (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    number          VARCHAR(30) NOT NULL UNIQUE,
    invoice_id      BIGINT NOT NULL REFERENCES invoices(id),
    customer_id     BIGINT NOT NULL REFERENCES customers(id),
    warehouse_id    BIGINT NOT NULL REFERENCES warehouses(id),
    return_date     DATE NOT NULL,
    reason          VARCHAR(255),
    subtotal        NUMERIC(15,2) NOT NULL,
    tax             NUMERIC(15,2) NOT NULL,
    total           NUMERIC(15,2) NOT NULL,
    created_by      VARCHAR(60),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE sales_return_lines (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    return_id       BIGINT NOT NULL REFERENCES sales_returns(id) ON DELETE CASCADE,
    product_id      BIGINT NOT NULL REFERENCES products(id),
    quantity        INT NOT NULL,
    unit_price      NUMERIC(15,2) NOT NULL,
    tax_rate        NUMERIC(5,2) NOT NULL DEFAULT 0,
    line_total      NUMERIC(15,2) NOT NULL
);

CREATE TABLE purchase_orders (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    number          VARCHAR(30) NOT NULL UNIQUE,
    supplier_id     BIGINT NOT NULL REFERENCES suppliers(id),
    warehouse_id    BIGINT NOT NULL REFERENCES warehouses(id),
    order_date      DATE NOT NULL,
    expected_date   DATE,
    status          VARCHAR(30) NOT NULL,
    subtotal        NUMERIC(15,2) NOT NULL DEFAULT 0,
    total           NUMERIC(15,2) NOT NULL DEFAULT 0,
    received_value  NUMERIC(15,2) NOT NULL DEFAULT 0,
    amount_paid     NUMERIC(15,2) NOT NULL DEFAULT 0,
    notes           VARCHAR(500),
    requires_approval BOOLEAN NOT NULL DEFAULT FALSE,
    approved_by     VARCHAR(60),
    approved_at     TIMESTAMPTZ,
    created_by      VARCHAR(60),
    version         BIGINT NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_purchase_orders_status ON purchase_orders(status);

CREATE TABLE purchase_order_lines (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    order_id        BIGINT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    product_id      BIGINT NOT NULL REFERENCES products(id),
    quantity        INT NOT NULL,
    received_qty    INT NOT NULL DEFAULT 0,
    unit_cost       NUMERIC(15,2) NOT NULL,
    line_total      NUMERIC(15,2) NOT NULL
);

CREATE TABLE goods_receipts (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    number          VARCHAR(30) NOT NULL UNIQUE,
    purchase_order_id BIGINT NOT NULL REFERENCES purchase_orders(id),
    receipt_date    DATE NOT NULL,
    total           NUMERIC(15,2) NOT NULL,
    notes           VARCHAR(255),
    created_by      VARCHAR(60),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE goods_receipt_lines (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    receipt_id      BIGINT NOT NULL REFERENCES goods_receipts(id) ON DELETE CASCADE,
    product_id      BIGINT NOT NULL REFERENCES products(id),
    quantity        INT NOT NULL,
    unit_cost       NUMERIC(15,2) NOT NULL
);

CREATE TABLE supplier_payments (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    number          VARCHAR(30) NOT NULL UNIQUE,
    purchase_order_id BIGINT NOT NULL REFERENCES purchase_orders(id),
    supplier_id     BIGINT NOT NULL REFERENCES suppliers(id),
    payment_date    DATE NOT NULL,
    amount          NUMERIC(15,2) NOT NULL,
    method          VARCHAR(20) NOT NULL,
    reference       VARCHAR(80),
    created_by      VARCHAR(60),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE accounts (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code        VARCHAR(10)  NOT NULL UNIQUE,
    name        VARCHAR(120) NOT NULL,
    type        VARCHAR(20)  NOT NULL,
    description VARCHAR(255),
    system      BOOLEAN NOT NULL DEFAULT FALSE,
    active      BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE journal_entries (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    number      VARCHAR(30) NOT NULL UNIQUE,
    entry_date  DATE NOT NULL,
    memo        VARCHAR(255) NOT NULL,
    source_type VARCHAR(30) NOT NULL,
    source_ref  VARCHAR(40),
    total       NUMERIC(15,2) NOT NULL,
    created_by  VARCHAR(60),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_journal_entries_date ON journal_entries(entry_date);

CREATE TABLE journal_lines (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    entry_id    BIGINT NOT NULL REFERENCES journal_entries(id),
    account_id  BIGINT NOT NULL REFERENCES accounts(id),
    debit       NUMERIC(15,2) NOT NULL DEFAULT 0,
    credit      NUMERIC(15,2) NOT NULL DEFAULT 0,
    description VARCHAR(255),
    CHECK (debit >= 0 AND credit >= 0 AND (debit = 0 OR credit = 0))
);
CREATE INDEX idx_journal_lines_account ON journal_lines(account_id);

CREATE TABLE expenses (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    number          VARCHAR(30) NOT NULL UNIQUE,
    category        VARCHAR(30) NOT NULL,
    description     VARCHAR(255) NOT NULL,
    supplier_id     BIGINT REFERENCES suppliers(id),
    expense_date    DATE NOT NULL,
    amount          NUMERIC(15,2) NOT NULL,
    payment_method  VARCHAR(20) NOT NULL,
    created_by      VARCHAR(60),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    actor       VARCHAR(60)  NOT NULL,
    action      VARCHAR(40)  NOT NULL,
    entity_type VARCHAR(40)  NOT NULL,
    entity_id   VARCHAR(40),
    summary     VARCHAR(500) NOT NULL,
    created_at  TIMESTAMPTZ  NOT NULL,
    prev_hash   VARCHAR(64)  NOT NULL,
    hash        VARCHAR(64)  NOT NULL UNIQUE
);
CREATE INDEX idx_audit_entity ON audit_logs(entity_type, entity_id);

CREATE TABLE notifications (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    type        VARCHAR(30)  NOT NULL,
    severity    VARCHAR(10)  NOT NULL,
    title       VARCHAR(160) NOT NULL,
    message     VARCHAR(500) NOT NULL,
    link        VARCHAR(200),
    target_role VARCHAR(20),
    is_read     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Immutable ledger & audit trail: posted journal data and audit logs can never be changed or deleted.
CREATE OR REPLACE FUNCTION forbid_mutation() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'Table % is append-only (immutable)', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_immutable BEFORE UPDATE OR DELETE ON audit_logs
    FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER journal_entries_immutable BEFORE UPDATE OR DELETE ON journal_entries
    FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER journal_lines_immutable BEFORE UPDATE OR DELETE ON journal_lines
    FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
