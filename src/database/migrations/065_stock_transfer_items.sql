-- ============================================================================
-- Order 15 (Stock Management): stock_transfer_items
-- ============================================================================

CREATE TABLE IF NOT EXISTS stock_transfer_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    stock_transfer_id BIGINT NOT NULL,

    product_id BIGINT NOT NULL,
    variant_id BIGINT NOT NULL,

    transfer_quantity NUMERIC(18,3) NOT NULL
        CHECK (transfer_quantity > 0),

    received_quantity NUMERIC(18,3) NOT NULL DEFAULT 0
        CHECK (received_quantity >= 0),

    unit_cost NUMERIC(18,2) NOT NULL DEFAULT 0,
    remarks TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_sti_transfer
        FOREIGN KEY (company_id, stock_transfer_id)
        REFERENCES stock_transfers(company_id, id),

    CONSTRAINT fk_sti_variant
        FOREIGN KEY (company_id, product_id, variant_id)
        REFERENCES product_variants(company_id, product_id, id)
);

CREATE INDEX IF NOT EXISTS idx_sti_transfer
    ON stock_transfer_items (company_id, stock_transfer_id);

CREATE INDEX IF NOT EXISTS idx_sti_variant
    ON stock_transfer_items (company_id, variant_id);
