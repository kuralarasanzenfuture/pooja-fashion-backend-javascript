-- ============================================================================
-- Order 4 (Purchase Management): goods_receipts
-- ============================================================================

CREATE TABLE IF NOT EXISTS goods_receipts (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,
    supplier_id BIGINT NOT NULL,
    purchase_order_id BIGINT,

    stock_location_id BIGINT NOT NULL,

    grn_number VARCHAR(50) NOT NULL,
    receipt_date DATE NOT NULL DEFAULT CURRENT_DATE,
    supplier_delivery_reference VARCHAR(100),

    status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (status IN (
            'draft',
            'posted',
            'cancelled'
        )),

    notes TEXT,
    received_by BIGINT,
    posted_by BIGINT,
    posted_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_goods_receipts_company_id UNIQUE (company_id, id),
    CONSTRAINT uq_goods_receipts_number UNIQUE (company_id, branch_id, grn_number),

    CONSTRAINT fk_goods_receipts_branch
        FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    CONSTRAINT fk_goods_receipts_supplier
        FOREIGN KEY (company_id, supplier_id)
        REFERENCES suppliers(company_id, id),

    CONSTRAINT fk_goods_receipts_po
        FOREIGN KEY (company_id, purchase_order_id)
        REFERENCES purchase_orders(company_id, id),

    CONSTRAINT fk_goods_receipts_location
        FOREIGN KEY (company_id, stock_location_id)
        REFERENCES stock_locations(company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_goods_receipts_supplier
    ON goods_receipts (company_id, supplier_id, receipt_date DESC);

CREATE INDEX IF NOT EXISTS idx_goods_receipts_po
    ON goods_receipts (company_id, purchase_order_id);

CREATE INDEX IF NOT EXISTS idx_goods_receipts_status
    ON goods_receipts (company_id, branch_id, status);
