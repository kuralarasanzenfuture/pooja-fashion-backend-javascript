-- ============================================================================
-- Order 3 (Purchase Management): purchase_order_items
-- ============================================================================

CREATE TABLE IF NOT EXISTS purchase_order_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    company_id BIGINT NOT NULL,
    purchase_order_id BIGINT NOT NULL,

    product_id BIGINT NOT NULL,
    variant_id BIGINT NOT NULL,
    unit_id BIGINT NOT NULL,

    sku VARCHAR(100) NOT NULL,
    product_name VARCHAR(200) NOT NULL,
    variant_name VARCHAR(200),

    ordered_quantity NUMERIC(18,3) NOT NULL,
    received_quantity NUMERIC(18,3) NOT NULL DEFAULT 0,

    unit_cost NUMERIC(18,4) NOT NULL,

    discount_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    tax_rate NUMERIC(8,4) NOT NULL DEFAULT 0,
    tax_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    line_total NUMERIC(18,2) NOT NULL DEFAULT 0,

    remarks TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_po_items_company_id
        UNIQUE (company_id, id),

    CONSTRAINT fk_po_items_order
        FOREIGN KEY (company_id, purchase_order_id)
        REFERENCES purchase_orders(company_id, id),

    CONSTRAINT fk_po_items_variant
        FOREIGN KEY (company_id, product_id, variant_id)
        REFERENCES product_variants(company_id, product_id, id),

    CONSTRAINT chk_po_items_quantity
        CHECK (
            ordered_quantity > 0
            AND received_quantity >= 0
            AND received_quantity <= ordered_quantity
        ),

    CONSTRAINT chk_po_items_amounts
        CHECK (
            unit_cost >= 0
            AND discount_amount >= 0
            AND tax_rate >= 0
            AND tax_amount >= 0
            AND line_total >= 0
        )
);

CREATE INDEX IF NOT EXISTS idx_po_items_order
    ON purchase_order_items(company_id, purchase_order_id);

CREATE INDEX IF NOT EXISTS idx_po_items_variant
    ON purchase_order_items(company_id, variant_id);
