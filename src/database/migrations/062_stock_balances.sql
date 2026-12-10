-- ============================================================================
-- Order 12 (Stock Management): stock_balances
-- Real-time stock balance per location & product variant with generated available_quantity.
-- ============================================================================

CREATE TABLE IF NOT EXISTS stock_balances (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    stock_location_id BIGINT NOT NULL,
    product_id BIGINT NOT NULL,
    variant_id BIGINT NOT NULL,

    quantity_on_hand NUMERIC(18,3) NOT NULL DEFAULT 0,
    quantity_reserved NUMERIC(18,3) NOT NULL DEFAULT 0,
    average_cost NUMERIC(18,2) NOT NULL DEFAULT 0,

    available_quantity NUMERIC(18,3)
        GENERATED ALWAYS AS (
            quantity_on_hand - quantity_reserved
        ) STORED,

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_stock_balances_location_variant UNIQUE (
        company_id,
        stock_location_id,
        variant_id
    ),

    CONSTRAINT fk_stock_balances_location
        FOREIGN KEY (company_id, stock_location_id)
        REFERENCES stock_locations(company_id, id),

    CONSTRAINT fk_stock_balances_variant
        FOREIGN KEY (company_id, product_id, variant_id)
        REFERENCES product_variants(company_id, product_id, id),

    CONSTRAINT chk_stock_balances_reserved CHECK (quantity_reserved >= 0),
    CONSTRAINT chk_stock_balances_avg_cost CHECK (average_cost >= 0)
);

CREATE INDEX IF NOT EXISTS idx_stock_balances_variant
    ON stock_balances (company_id, variant_id);

CREATE INDEX IF NOT EXISTS idx_stock_balances_product
    ON stock_balances (company_id, product_id);
