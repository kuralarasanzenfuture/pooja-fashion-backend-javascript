-- ============================================================================
-- Order 20 (Stock Management): stock_reservations
-- ============================================================================

CREATE TABLE IF NOT EXISTS stock_reservations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,

    stock_location_id BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    variant_id BIGINT NOT NULL,

    reservation_number VARCHAR(50) NOT NULL,

    reference_type VARCHAR(40),
    reference_id BIGINT,

    reserved_quantity NUMERIC(18,3) NOT NULL
        CHECK (reserved_quantity > 0),

    status VARCHAR(30) NOT NULL DEFAULT 'active'
        CHECK (status IN (
            'active',
            'released',
            'converted',
            'expired',
            'cancelled'
        )),

    expires_at TIMESTAMPTZ,
    remarks TEXT,

    created_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    released_at TIMESTAMPTZ,

    CONSTRAINT uq_stock_reservations_company_id UNIQUE (company_id, id),
    CONSTRAINT uq_stock_reservations_number UNIQUE (company_id, reservation_number),

    CONSTRAINT fk_stock_reservations_branch
        FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    CONSTRAINT fk_stock_reservations_location
        FOREIGN KEY (company_id, stock_location_id)
        REFERENCES stock_locations(company_id, id),

    CONSTRAINT fk_stock_reservations_variant
        FOREIGN KEY (company_id, product_id, variant_id)
        REFERENCES product_variants(company_id, product_id, id)
);

CREATE INDEX IF NOT EXISTS idx_stock_reservations_status
    ON stock_reservations (company_id, stock_location_id, variant_id, status);

CREATE INDEX IF NOT EXISTS idx_stock_reservations_reference
    ON stock_reservations (company_id, reference_type, reference_id);
