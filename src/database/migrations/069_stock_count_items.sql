-- ============================================================================
-- Order 19 (Stock Management): stock_count_items
-- Physical cycle count items with PostgreSQL-generated variance_quantity.
-- ============================================================================

CREATE TABLE IF NOT EXISTS stock_count_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    stock_count_id BIGINT NOT NULL,

    product_id BIGINT NOT NULL,
    variant_id BIGINT NOT NULL,

    system_quantity NUMERIC(18,3) NOT NULL DEFAULT 0,
    counted_quantity NUMERIC(18,3) NOT NULL DEFAULT 0,

    variance_quantity NUMERIC(18,3)
        GENERATED ALWAYS AS (
            counted_quantity - system_quantity
        ) STORED,

    unit_cost NUMERIC(18,2) NOT NULL DEFAULT 0,
    remarks TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_stock_count_items_variant UNIQUE (company_id, stock_count_id, variant_id),

    CONSTRAINT fk_sci_count
        FOREIGN KEY (company_id, stock_count_id)
        REFERENCES stock_counts(company_id, id),

    CONSTRAINT fk_sci_variant
        FOREIGN KEY (company_id, product_id, variant_id)
        REFERENCES product_variants(company_id, product_id, id)
);

CREATE INDEX IF NOT EXISTS idx_sci_count
    ON stock_count_items (company_id, stock_count_id);
