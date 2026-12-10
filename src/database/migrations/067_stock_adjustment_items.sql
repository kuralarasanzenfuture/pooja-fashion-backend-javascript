-- ============================================================================
-- Order 17 (Stock Management): stock_adjustment_items
-- ============================================================================

CREATE TABLE IF NOT EXISTS stock_adjustment_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    stock_adjustment_id BIGINT NOT NULL,

    product_id BIGINT NOT NULL,
    variant_id BIGINT NOT NULL,

    adjustment_type VARCHAR(20) NOT NULL
        CHECK (adjustment_type IN ('increase', 'decrease')),

    quantity NUMERIC(18,3) NOT NULL
        CHECK (quantity > 0),

    unit_cost NUMERIC(18,2) NOT NULL DEFAULT 0,
    remarks TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_sai_adjustment
        FOREIGN KEY (company_id, stock_adjustment_id)
        REFERENCES stock_adjustments(company_id, id),

    CONSTRAINT fk_sai_variant
        FOREIGN KEY (company_id, product_id, variant_id)
        REFERENCES product_variants(company_id, product_id, id)
);

CREATE INDEX IF NOT EXISTS idx_sai_adjustment
    ON stock_adjustment_items (company_id, stock_adjustment_id);
