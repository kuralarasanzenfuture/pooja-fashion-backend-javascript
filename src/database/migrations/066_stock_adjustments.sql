-- ============================================================================
-- Order 16 (Stock Management): stock_adjustments
-- ============================================================================

CREATE TABLE IF NOT EXISTS stock_adjustments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,
    stock_location_id BIGINT NOT NULL,

    adjustment_number VARCHAR(50) NOT NULL,
    adjustment_date DATE NOT NULL DEFAULT CURRENT_DATE,

    adjustment_reason VARCHAR(40) NOT NULL
        CHECK (adjustment_reason IN (
            'damaged',
            'missing',
            'excess',
            'correction',
            'other'
        )),

    status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'posted', 'cancelled')),

    remarks TEXT,
    created_by BIGINT,
    posted_by BIGINT,
    posted_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_stock_adjustments_company_id UNIQUE (company_id, id),
    CONSTRAINT uq_stock_adjustments_number UNIQUE (company_id, branch_id, adjustment_number),

    CONSTRAINT fk_stock_adjustments_branch
        FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    CONSTRAINT fk_stock_adjustments_location
        FOREIGN KEY (company_id, stock_location_id)
        REFERENCES stock_locations(company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_stock_adjustments_status
    ON stock_adjustments (company_id, branch_id, status, adjustment_date DESC);
