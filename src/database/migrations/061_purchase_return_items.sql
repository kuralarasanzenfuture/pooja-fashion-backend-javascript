-- ============================================================================
-- Order 11 (Purchase Management): purchase_return_items
-- ============================================================================

CREATE TABLE IF NOT EXISTS purchase_return_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    purchase_return_id BIGINT NOT NULL,
    purchase_invoice_item_id BIGINT NOT NULL,

    product_id BIGINT NOT NULL,
    variant_id BIGINT NOT NULL,

    quantity NUMERIC(18,3) NOT NULL
        CHECK (quantity > 0),

    unit_cost NUMERIC(18,2) NOT NULL DEFAULT 0,
    tax_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    line_total NUMERIC(18,2) NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_pri_return
        FOREIGN KEY (company_id, purchase_return_id)
        REFERENCES purchase_returns(company_id, id),

    CONSTRAINT fk_pri_variant
        FOREIGN KEY (company_id, product_id, variant_id)
        REFERENCES product_variants(company_id, product_id, id)
);

CREATE INDEX IF NOT EXISTS idx_pri_return
    ON purchase_return_items (company_id, purchase_return_id);

CREATE INDEX IF NOT EXISTS idx_pri_invoice_item
    ON purchase_return_items (company_id, purchase_invoice_item_id);

CREATE INDEX IF NOT EXISTS idx_pri_variant
    ON purchase_return_items (company_id, variant_id);
