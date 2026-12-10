-- ============================================================================
-- Order 5 (Purchase Management): goods_receipt_items
-- ============================================================================

CREATE TABLE IF NOT EXISTS goods_receipt_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    goods_receipt_id BIGINT NOT NULL,
    purchase_order_item_id BIGINT,

    product_id BIGINT NOT NULL,
    variant_id BIGINT NOT NULL,
    unit_id BIGINT NOT NULL,

    received_quantity NUMERIC(18,3) NOT NULL
        CHECK (received_quantity > 0),

    accepted_quantity NUMERIC(18,3) NOT NULL DEFAULT 0
        CHECK (accepted_quantity >= 0),

    rejected_quantity NUMERIC(18,3) NOT NULL DEFAULT 0
        CHECK (rejected_quantity >= 0),

    unit_cost NUMERIC(18,2) NOT NULL DEFAULT 0,
    rejection_reason TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_goods_receipt_items_company_id UNIQUE (company_id, id),

    CONSTRAINT chk_grn_items_accepted_rejected CHECK (
        accepted_quantity + rejected_quantity <= received_quantity
    ),

    CONSTRAINT fk_grn_items_receipt
        FOREIGN KEY (company_id, goods_receipt_id)
        REFERENCES goods_receipts(company_id, id),

    CONSTRAINT fk_grn_items_variant
        FOREIGN KEY (company_id, product_id, variant_id)
        REFERENCES product_variants(company_id, product_id, id),

    CONSTRAINT fk_grn_items_unit
        FOREIGN KEY (company_id, unit_id)
        REFERENCES units(company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_grn_items_receipt
    ON goods_receipt_items (company_id, goods_receipt_id);

CREATE INDEX IF NOT EXISTS idx_grn_items_po_item
    ON goods_receipt_items (company_id, purchase_order_item_id);

CREATE INDEX IF NOT EXISTS idx_grn_items_variant
    ON goods_receipt_items (company_id, variant_id);
