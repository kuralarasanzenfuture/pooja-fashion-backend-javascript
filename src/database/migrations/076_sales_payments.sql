-- ============================================================================
-- Migration 076: Sales Payments (Split & Tender Payments)
-- Order 6 of 11
-- ============================================================================

CREATE TABLE IF NOT EXISTS sales_payments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,

    sale_id BIGINT NOT NULL,
    pos_session_id BIGINT,

    payment_method_id BIGINT NOT NULL,

    payment_number VARCHAR(50) NOT NULL,
    payment_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    amount NUMERIC(18,2) NOT NULL
        CHECK (amount > 0),

    reference_number VARCHAR(100),

    status VARCHAR(20) NOT NULL DEFAULT 'posted'
        CHECK (status IN ('posted', 'failed', 'cancelled')),

    notes TEXT,
    created_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, id),
    UNIQUE (company_id, payment_number),

    FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    FOREIGN KEY (company_id, sale_id)
        REFERENCES sales(company_id, id),

    FOREIGN KEY (company_id, pos_session_id)
        REFERENCES pos_register_sessions(company_id, id),

    FOREIGN KEY (company_id, payment_method_id)
        REFERENCES payment_methods(company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_sales_payments_sale
    ON sales_payments(company_id, sale_id);

CREATE INDEX IF NOT EXISTS idx_sales_payments_session
    ON sales_payments(company_id, pos_session_id);

CREATE INDEX IF NOT EXISTS idx_sales_payments_method
    ON sales_payments(company_id, payment_method_id);
