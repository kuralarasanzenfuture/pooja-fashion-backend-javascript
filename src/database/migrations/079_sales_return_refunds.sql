-- ============================================================================
-- Migration 079: Sales Return Refunds
-- Order 9 of 11
-- ============================================================================

CREATE TABLE IF NOT EXISTS sales_return_refunds (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,

    sales_return_id BIGINT NOT NULL,
    payment_method_id BIGINT NOT NULL,

    refund_number VARCHAR(50) NOT NULL,
    refund_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    refund_amount NUMERIC(18,2) NOT NULL
        CHECK (refund_amount > 0),

    reference_number VARCHAR(100),

    status VARCHAR(20) NOT NULL DEFAULT 'posted'
        CHECK (status IN ('posted', 'failed', 'cancelled')),

    notes TEXT,
    created_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, id),
    UNIQUE (company_id, refund_number),

    FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    FOREIGN KEY (company_id, sales_return_id)
        REFERENCES sales_returns(company_id, id),

    FOREIGN KEY (company_id, payment_method_id)
        REFERENCES payment_methods(company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_sales_return_refunds_return
    ON sales_return_refunds(company_id, sales_return_id);

CREATE INDEX IF NOT EXISTS idx_sales_return_refunds_method
    ON sales_return_refunds(company_id, payment_method_id);
