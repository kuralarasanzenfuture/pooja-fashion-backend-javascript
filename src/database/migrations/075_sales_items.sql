-- ============================================================================
-- Migration 075: Sales Items (Billing Line Items)
-- Order 5 of 11
-- ============================================================================

CREATE TABLE IF NOT EXISTS sales_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    sale_id BIGINT NOT NULL,

    product_id BIGINT NOT NULL,
    variant_id BIGINT NOT NULL,
    unit_id BIGINT NOT NULL,

    sku_snapshot VARCHAR(100),
    barcode_snapshot VARCHAR(100),
    product_name_snapshot VARCHAR(200) NOT NULL,
    variant_name_snapshot VARCHAR(200),

    quantity NUMERIC(18,3) NOT NULL
        CHECK (quantity > 0),

    unit_price NUMERIC(18,2) NOT NULL DEFAULT 0,
    unit_cost NUMERIC(18,2) NOT NULL DEFAULT 0,

    gross_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(18,2) NOT NULL DEFAULT 0,

    taxable_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    cgst_rate NUMERIC(8,4) NOT NULL DEFAULT 0,
    cgst_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    sgst_rate NUMERIC(8,4) NOT NULL DEFAULT 0,
    sgst_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    igst_rate NUMERIC(8,4) NOT NULL DEFAULT 0,
    igst_amount NUMERIC(18,2) NOT NULL DEFAULT 0,

    line_total NUMERIC(18,2) NOT NULL DEFAULT 0,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, id),

    FOREIGN KEY (company_id, sale_id)
        REFERENCES sales(company_id, id),

    FOREIGN KEY (company_id, product_id, variant_id)
        REFERENCES product_variants(company_id, product_id, id),

    FOREIGN KEY (company_id, unit_id)
        REFERENCES units(company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_sales_items_sale
    ON sales_items(company_id, sale_id);

CREATE INDEX IF NOT EXISTS idx_sales_items_variant
    ON sales_items(company_id, variant_id);
