-- ============================================================================
-- Order 18 (Stock Management): stock_counts
-- ============================================================================

CREATE TABLE IF NOT EXISTS stock_counts (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,
    stock_location_id BIGINT NOT NULL,

    count_number VARCHAR(50) NOT NULL,
    count_date DATE NOT NULL DEFAULT CURRENT_DATE,

    status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (status IN (
            'draft',
            'in_progress',
            'completed',
            'posted',
            'cancelled'
        )),

    notes TEXT,
    created_by BIGINT,
    completed_by BIGINT,
    posted_by BIGINT,
    posted_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_stock_counts_company_id UNIQUE (company_id, id),
    CONSTRAINT uq_stock_counts_number UNIQUE (company_id, branch_id, count_number),

    CONSTRAINT fk_stock_counts_branch
        FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    CONSTRAINT fk_stock_counts_location
        FOREIGN KEY (company_id, stock_location_id)
        REFERENCES stock_locations(company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_stock_counts_status
    ON stock_counts (company_id, branch_id, status, count_date DESC);
