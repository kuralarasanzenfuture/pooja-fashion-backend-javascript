-- ============================================================================
-- Order 14 (Stock Management): stock_transfers
-- ============================================================================

CREATE TABLE IF NOT EXISTS stock_transfers (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,

    transfer_number VARCHAR(50) NOT NULL,
    transfer_date DATE NOT NULL DEFAULT CURRENT_DATE,

    from_location_id BIGINT NOT NULL,
    to_location_id BIGINT NOT NULL,

    status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (status IN (
            'draft',
            'shipped',
            'partially_received',
            'received',
            'cancelled'
        )),

    notes TEXT,
    created_by BIGINT,
    shipped_by BIGINT,
    shipped_at TIMESTAMPTZ,
    received_by BIGINT,
    received_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_stock_transfers_company_id UNIQUE (company_id, id),
    CONSTRAINT uq_stock_transfers_number UNIQUE (company_id, branch_id, transfer_number),
    CONSTRAINT chk_stock_transfers_locations CHECK (from_location_id <> to_location_id),

    CONSTRAINT fk_stock_transfers_branch
        FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    CONSTRAINT fk_stock_transfers_from_location
        FOREIGN KEY (company_id, from_location_id)
        REFERENCES stock_locations(company_id, id),

    CONSTRAINT fk_stock_transfers_to_location
        FOREIGN KEY (company_id, to_location_id)
        REFERENCES stock_locations(company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_stock_transfers_status
    ON stock_transfers (company_id, branch_id, status, transfer_date DESC);
