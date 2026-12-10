-- ============================================================================
-- Order 7 (Purchase Management): purchase_invoice_items
-- ============================================================================

CREATE TABLE IF NOT EXISTS purchase_invoice_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    purchase_invoice_id BIGINT NOT NULL,
    goods_receipt_item_id BIGINT,

    product_id BIGINT NOT NULL,
    variant_id BIGINT NOT NULL,
    unit_id BIGINT NOT NULL,

    sku_snapshot VARCHAR(100),
    product_name_snapshot VARCHAR(200),
    variant_name_snapshot VARCHAR(200),

    quantity NUMERIC(18,3) NOT NULL
        CHECK (quantity > 0),

    unit_cost NUMERIC(18,2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(18,2) NOT NULL DEFAULT 0,

    taxable_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    cgst_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    sgst_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    igst_amount NUMERIC(18,2) NOT NULL DEFAULT 0,

    line_total NUMERIC(18,2) NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_purchase_invoice_items_company_id UNIQUE (company_id, id),

    CONSTRAINT fk_pi_items_invoice
        FOREIGN KEY (company_id, purchase_invoice_id)
        REFERENCES purchase_invoices(company_id, id),

    CONSTRAINT fk_pi_items_variant
        FOREIGN KEY (company_id, product_id, variant_id)
        REFERENCES product_variants(company_id, product_id, id),

    CONSTRAINT fk_pi_items_unit
        FOREIGN KEY (company_id, unit_id)
        REFERENCES units(company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_pi_items_invoice
    ON purchase_invoice_items (company_id, purchase_invoice_id);

CREATE INDEX IF NOT EXISTS idx_pi_items_grn_item
    ON purchase_invoice_items (company_id, goods_receipt_item_id);

CREATE INDEX IF NOT EXISTS idx_pi_items_variant
    ON purchase_invoice_items (company_id, variant_id);
