-- ============================================================================
-- Order 2 (Purchase Management): purchase_orders
-- ============================================================================

CREATE TABLE IF NOT EXISTS purchase_orders (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,
    supplier_id BIGINT NOT NULL,

    order_no VARCHAR(50) NOT NULL,
    order_date DATE NOT NULL DEFAULT CURRENT_DATE,
    expected_delivery_date DATE,

    supplier_reference VARCHAR(100),

    order_status VARCHAR(30) NOT NULL DEFAULT 'draft',

    subtotal NUMERIC(18,2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    tax_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    grand_total NUMERIC(18,2) NOT NULL DEFAULT 0,

    notes TEXT,

    created_by BIGINT,
    approved_by BIGINT,
    approved_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_purchase_orders_company_id
        UNIQUE (company_id, id),

    CONSTRAINT uq_purchase_orders_number
        UNIQUE (company_id, branch_id, order_no),

    CONSTRAINT fk_purchase_orders_branch
        FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    CONSTRAINT fk_purchase_orders_supplier
        FOREIGN KEY (company_id, supplier_id)
        REFERENCES suppliers(company_id, id),

    CONSTRAINT chk_purchase_orders_status
        CHECK (order_status IN (
            'draft', 'sent', 'approved',
            'partially_received', 'completed', 'cancelled'
        )),

    CONSTRAINT chk_purchase_orders_amounts
        CHECK (
            subtotal >= 0
            AND discount_amount >= 0
            AND tax_amount >= 0
            AND grand_total >= 0
        )
);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_supplier
    ON purchase_orders(company_id, supplier_id, order_date DESC);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_status
    ON purchase_orders(company_id, branch_id, order_status);
