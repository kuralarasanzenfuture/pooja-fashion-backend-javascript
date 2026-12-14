-- ============================================================================
-- Migration 074: Sales (Billing Header for POS Bills & Invoices)
-- Order 4 of 11
-- ============================================================================

CREATE TABLE IF NOT EXISTS sales (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,

    pos_register_id BIGINT,
    pos_session_id BIGINT,
    stock_location_id BIGINT NOT NULL,

    customer_id BIGINT,

    sale_number VARCHAR(50) NOT NULL,
    invoice_number VARCHAR(50),

    sale_type VARCHAR(30) NOT NULL DEFAULT 'pos'
        CHECK (sale_type IN ('pos', 'invoice')),

    sale_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (status IN (
            'draft',
            'held',
            'posted',
            'partially_returned',
            'returned',
            'cancelled'
        )),

    customer_name_snapshot VARCHAR(200),
    customer_phone_snapshot VARCHAR(30),

    item_count INTEGER NOT NULL DEFAULT 0,
    total_quantity NUMERIC(18,3) NOT NULL DEFAULT 0,

    subtotal NUMERIC(18,2) NOT NULL DEFAULT 0,
    item_discount_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    bill_discount_amount NUMERIC(18,2) NOT NULL DEFAULT 0,

    taxable_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    cgst_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    sgst_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    igst_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    cess_amount NUMERIC(18,2) NOT NULL DEFAULT 0,

    round_off NUMERIC(18,2) NOT NULL DEFAULT 0,
    grand_total NUMERIC(18,2) NOT NULL DEFAULT 0,

    paid_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    due_amount NUMERIC(18,2) NOT NULL DEFAULT 0,

    notes TEXT,

    created_by BIGINT,
    posted_by BIGINT,
    posted_at TIMESTAMPTZ,

    cancelled_by BIGINT,
    cancelled_at TIMESTAMPTZ,
    cancellation_reason TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, id),
    CONSTRAINT uq_sales_company_customer_id UNIQUE (company_id, customer_id, id),
    UNIQUE (company_id, branch_id, sale_number),
    UNIQUE (company_id, branch_id, invoice_number),

    FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    FOREIGN KEY (company_id, pos_register_id)
        REFERENCES pos_registers(company_id, id),

    FOREIGN KEY (company_id, pos_session_id)
        REFERENCES pos_register_sessions(company_id, id),

    FOREIGN KEY (company_id, stock_location_id)
        REFERENCES stock_locations(company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_sales_company_date
    ON sales(company_id, sale_date DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_sales_status
    ON sales(company_id, branch_id, status);

CREATE INDEX IF NOT EXISTS idx_sales_customer
    ON sales(company_id, customer_id);

CREATE INDEX IF NOT EXISTS idx_sales_session
    ON sales(company_id, pos_session_id);
