-- ============================================================================
-- Migration 077: Sales Returns
-- Order 7 of 11
-- ============================================================================

CREATE TABLE IF NOT EXISTS sales_returns (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,

    original_sale_id BIGINT NOT NULL,
    customer_id BIGINT,

    stock_location_id BIGINT NOT NULL,

    return_number VARCHAR(50) NOT NULL,
    return_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    return_reason VARCHAR(40) NOT NULL
        CHECK (return_reason IN (
            'defective',
            'wrong_size',
            'wrong_product',
            'customer_changed_mind',
            'quality_issue',
            'other'
        )),

    settlement_type VARCHAR(30) NOT NULL DEFAULT 'refund'
        CHECK (settlement_type IN (
            'refund',
            'customer_credit',
            'exchange'
        )),

    status VARCHAR(20) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'posted', 'cancelled')),

    subtotal NUMERIC(18,2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    tax_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    grand_total NUMERIC(18,2) NOT NULL DEFAULT 0,

    notes TEXT,

    created_by BIGINT,
    posted_by BIGINT,
    posted_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, id),
    UNIQUE (company_id, branch_id, return_number),

    FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    FOREIGN KEY (company_id, original_sale_id)
        REFERENCES sales(company_id, id),

    FOREIGN KEY (company_id, stock_location_id)
        REFERENCES stock_locations(company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_sales_returns_sale
    ON sales_returns(company_id, original_sale_id);

CREATE INDEX IF NOT EXISTS idx_sales_returns_status
    ON sales_returns(company_id, branch_id, status);

CREATE INDEX IF NOT EXISTS idx_sales_returns_date
    ON sales_returns(company_id, return_date DESC);
