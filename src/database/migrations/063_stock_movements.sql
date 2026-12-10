-- ============================================================================
-- Order 13 (Stock Management): stock_movements
-- Immutable stock movement ledger enforcing XOR (quantity_in vs quantity_out).
-- ============================================================================

CREATE TABLE IF NOT EXISTS stock_movements (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,

    stock_location_id BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    variant_id BIGINT NOT NULL,

    movement_number VARCHAR(50) NOT NULL,
    movement_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    movement_type VARCHAR(40) NOT NULL
        CHECK (movement_type IN (
            'purchase_receipt',
            'purchase_return',
            'sale',
            'sale_return',
            'transfer_in',
            'transfer_out',
            'adjustment_in',
            'adjustment_out',
            'opening_stock'
        )),

    source_type VARCHAR(50),
    source_id BIGINT,
    source_item_id BIGINT,

    quantity_in NUMERIC(18,3) NOT NULL DEFAULT 0,
    quantity_out NUMERIC(18,3) NOT NULL DEFAULT 0,

    unit_cost NUMERIC(18,2) NOT NULL DEFAULT 0,
    balance_after NUMERIC(18,3),

    remarks TEXT,
    created_by BIGINT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_stock_movements_xor CHECK (
        (quantity_in > 0 AND quantity_out = 0)
        OR
        (quantity_out > 0 AND quantity_in = 0)
    ),

    CONSTRAINT uq_stock_movements_number UNIQUE (company_id, movement_number),

    CONSTRAINT fk_stock_movements_branch
        FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    CONSTRAINT fk_stock_movements_location
        FOREIGN KEY (company_id, stock_location_id)
        REFERENCES stock_locations(company_id, id),

    CONSTRAINT fk_stock_movements_variant
        FOREIGN KEY (company_id, product_id, variant_id)
        REFERENCES product_variants(company_id, product_id, id)
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_variant_date
    ON stock_movements (
        company_id,
        variant_id,
        movement_date
    );

CREATE INDEX IF NOT EXISTS idx_stock_movements_source
    ON stock_movements (
        company_id,
        source_type,
        source_id
    );

CREATE INDEX IF NOT EXISTS idx_stock_movements_location_date
    ON stock_movements (
        company_id,
        stock_location_id,
        movement_date DESC
    );
