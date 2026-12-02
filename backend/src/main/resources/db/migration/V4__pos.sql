-- ============================================================
-- Point of sale: outlets, registers, cash sessions, sales, refunds, parked carts, loyalty
-- ============================================================
ALTER TABLE customers ADD COLUMN loyalty_points INT NOT NULL DEFAULT 0 CHECK (loyalty_points >= 0);

INSERT INTO accounts (code, name, type, description, system) VALUES
('6950', 'Cash Over / Short', 'EXPENSE', 'Till count differences found when a register session closes', TRUE);

CREATE TABLE pos_outlets (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code         VARCHAR(20)  NOT NULL UNIQUE,
    name         VARCHAR(120) NOT NULL,
    address      VARCHAR(255),
    warehouse_id BIGINT       NOT NULL REFERENCES warehouses (id),
    active       BOOLEAN      NOT NULL DEFAULT TRUE
);

CREATE TABLE pos_registers (
    id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code      VARCHAR(20)  NOT NULL UNIQUE,
    name      VARCHAR(120) NOT NULL,
    outlet_id BIGINT       NOT NULL REFERENCES pos_outlets (id),
    active    BOOLEAN      NOT NULL DEFAULT TRUE
);

CREATE TABLE pos_sessions (
    id             BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    number         VARCHAR(30)    NOT NULL UNIQUE,
    register_id    BIGINT         NOT NULL REFERENCES pos_registers (id),
    cashier        VARCHAR(60)    NOT NULL,
    cashier_name   VARCHAR(120)   NOT NULL,
    status         VARCHAR(10)    NOT NULL,
    opened_at      TIMESTAMPTZ    NOT NULL,
    closed_at      TIMESTAMPTZ,
    opening_float  NUMERIC(14, 2) NOT NULL CHECK (opening_float >= 0),
    counted_cash   NUMERIC(14, 2),
    expected_cash  NUMERIC(14, 2),
    over_short     NUMERIC(14, 2),
    closing_note   VARCHAR(255),
    version        BIGINT         NOT NULL DEFAULT 0
);
-- One open session per register at a time.
CREATE UNIQUE INDEX pos_sessions_one_open ON pos_sessions (register_id) WHERE status = 'OPEN';
CREATE INDEX pos_sessions_cashier ON pos_sessions (cashier, status);

CREATE TABLE pos_cash_movements (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    session_id BIGINT         NOT NULL REFERENCES pos_sessions (id),
    type       VARCHAR(5)     NOT NULL,
    amount     NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    reason     VARCHAR(160)   NOT NULL,
    created_by VARCHAR(60)    NOT NULL,
    created_at TIMESTAMPTZ    NOT NULL
);
CREATE INDEX pos_cash_movements_session ON pos_cash_movements (session_id);

CREATE TABLE pos_sales (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    number           VARCHAR(30)    NOT NULL UNIQUE,
    client_ref       VARCHAR(64)    NOT NULL UNIQUE,
    session_id       BIGINT         NOT NULL REFERENCES pos_sessions (id),
    register_id      BIGINT         NOT NULL REFERENCES pos_registers (id),
    customer_id      BIGINT REFERENCES customers (id),
    cashier          VARCHAR(60)    NOT NULL,
    sold_at          TIMESTAMPTZ    NOT NULL,
    status           VARCHAR(20)    NOT NULL,
    gross            NUMERIC(14, 2) NOT NULL,
    line_discount    NUMERIC(14, 2) NOT NULL,
    cart_discount    NUMERIC(14, 2) NOT NULL,
    loyalty_discount NUMERIC(14, 2) NOT NULL,
    net_amount       NUMERIC(14, 2) NOT NULL,
    tax              NUMERIC(14, 2) NOT NULL,
    total            NUMERIC(14, 2) NOT NULL,
    tendered         NUMERIC(14, 2) NOT NULL,
    change_due       NUMERIC(14, 2) NOT NULL,
    cost             NUMERIC(14, 2) NOT NULL,
    points_earned    INT            NOT NULL DEFAULT 0,
    points_redeemed  INT            NOT NULL DEFAULT 0,
    refunded_total   NUMERIC(14, 2) NOT NULL DEFAULT 0,
    note             VARCHAR(255)
);
CREATE INDEX pos_sales_session ON pos_sales (session_id);
CREATE INDEX pos_sales_sold_at ON pos_sales (sold_at);

CREATE TABLE pos_sale_lines (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sale_id       BIGINT         NOT NULL REFERENCES pos_sales (id) ON DELETE CASCADE,
    line_no       INT            NOT NULL,
    product_id    BIGINT         NOT NULL REFERENCES products (id),
    sku           VARCHAR(40)    NOT NULL,
    name          VARCHAR(160)   NOT NULL,
    quantity      INT            NOT NULL CHECK (quantity > 0),
    unit_price    NUMERIC(14, 2) NOT NULL,
    discount_pct  NUMERIC(5, 2)  NOT NULL DEFAULT 0,
    net_amount    NUMERIC(14, 2) NOT NULL,
    tax_rate      NUMERIC(5, 2)  NOT NULL,
    tax           NUMERIC(14, 2) NOT NULL,
    total         NUMERIC(14, 2) NOT NULL,
    unit_cost     NUMERIC(14, 2) NOT NULL,
    returned_qty  INT            NOT NULL DEFAULT 0
);
CREATE INDEX pos_sale_lines_sale ON pos_sale_lines (sale_id);

CREATE TABLE pos_payments (
    id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    sale_id   BIGINT         NOT NULL REFERENCES pos_sales (id) ON DELETE CASCADE,
    method    VARCHAR(20)    NOT NULL,
    amount    NUMERIC(14, 2) NOT NULL,
    tendered  NUMERIC(14, 2) NOT NULL,
    reference VARCHAR(60)
);
CREATE INDEX pos_payments_sale ON pos_payments (sale_id);

CREATE TABLE pos_refunds (
    id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    number      VARCHAR(30)    NOT NULL UNIQUE,
    sale_id     BIGINT         NOT NULL REFERENCES pos_sales (id),
    session_id  BIGINT         NOT NULL REFERENCES pos_sessions (id),
    cashier     VARCHAR(60)    NOT NULL,
    refunded_at TIMESTAMPTZ    NOT NULL,
    method      VARCHAR(20)    NOT NULL,
    net_amount  NUMERIC(14, 2) NOT NULL,
    tax         NUMERIC(14, 2) NOT NULL,
    total       NUMERIC(14, 2) NOT NULL,
    cost        NUMERIC(14, 2) NOT NULL,
    reason      VARCHAR(255)   NOT NULL
);
CREATE INDEX pos_refunds_sale ON pos_refunds (sale_id);

CREATE TABLE pos_refund_lines (
    id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    refund_id    BIGINT         NOT NULL REFERENCES pos_refunds (id) ON DELETE CASCADE,
    sale_line_id BIGINT         NOT NULL REFERENCES pos_sale_lines (id),
    quantity     INT            NOT NULL CHECK (quantity > 0),
    net_amount   NUMERIC(14, 2) NOT NULL,
    tax          NUMERIC(14, 2) NOT NULL
);

CREATE TABLE pos_held_carts (
    id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    register_id   BIGINT         NOT NULL REFERENCES pos_registers (id),
    cashier       VARCHAR(60)    NOT NULL,
    label         VARCHAR(80)    NOT NULL,
    customer_name VARCHAR(160),
    item_count    INT            NOT NULL,
    total         NUMERIC(14, 2) NOT NULL,
    payload       TEXT           NOT NULL,
    created_at    TIMESTAMPTZ    NOT NULL
);
CREATE INDEX pos_held_carts_register ON pos_held_carts (register_id);
