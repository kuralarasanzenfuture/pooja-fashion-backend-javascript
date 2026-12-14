-- ============================================================================
-- Migration 080: Sales Exchanges
-- Order 10 of 11
-- ============================================================================

CREATE TABLE IF NOT EXISTS sales_exchanges (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,

    exchange_number VARCHAR(50) NOT NULL,

    sales_return_id BIGINT NOT NULL,
    replacement_sale_id BIGINT,

    exchange_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    returned_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    replacement_amount NUMERIC(18,2) NOT NULL DEFAULT 0,

    customer_difference NUMERIC(18,2)
        GENERATED ALWAYS AS (
            replacement_amount - returned_amount
        ) STORED,

    status VARCHAR(20) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'posted', 'cancelled')),

    notes TEXT,
    created_by BIGINT,
    posted_by BIGINT,
    posted_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, id),
    UNIQUE (company_id, branch_id, exchange_number),

    FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    FOREIGN KEY (company_id, sales_return_id)
        REFERENCES sales_returns(company_id, id),

    FOREIGN KEY (company_id, replacement_sale_id)
        REFERENCES sales(company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_sales_exchanges_return
    ON sales_exchanges(company_id, sales_return_id);

CREATE INDEX IF NOT EXISTS idx_sales_exchanges_replacement
    ON sales_exchanges(company_id, replacement_sale_id);
