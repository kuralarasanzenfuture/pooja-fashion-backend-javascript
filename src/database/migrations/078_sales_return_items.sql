-- ============================================================================
-- Migration 078: Sales Return Items
-- Order 8 of 11
-- ============================================================================

CREATE TABLE IF NOT EXISTS sales_return_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    sales_return_id BIGINT NOT NULL,

    original_sale_item_id BIGINT NOT NULL,

    product_id BIGINT NOT NULL,
    variant_id BIGINT NOT NULL,

    sku_snapshot VARCHAR(100),
    product_name_snapshot VARCHAR(200),

    return_quantity NUMERIC(18,3) NOT NULL
        CHECK (return_quantity > 0),

    unit_price NUMERIC(18,2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    taxable_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    tax_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    line_total NUMERIC(18,2) NOT NULL DEFAULT 0,

    stock_disposition VARCHAR(20) NOT NULL DEFAULT 'resalable'
        CHECK (stock_disposition IN (
            'resalable',
            'damaged',
            'quarantine',
            'no_restock'
        )),

    remarks TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, id),

    FOREIGN KEY (company_id, sales_return_id)
        REFERENCES sales_returns(company_id, id),

    FOREIGN KEY (company_id, original_sale_item_id)
        REFERENCES sales_items(company_id, id),

    FOREIGN KEY (company_id, product_id, variant_id)
        REFERENCES product_variants(company_id, product_id, id)
);

CREATE INDEX IF NOT EXISTS idx_sales_return_items_return
    ON sales_return_items(company_id, sales_return_id);

CREATE INDEX IF NOT EXISTS idx_sales_return_items_orig_item
    ON sales_return_items(company_id, original_sale_item_id);
