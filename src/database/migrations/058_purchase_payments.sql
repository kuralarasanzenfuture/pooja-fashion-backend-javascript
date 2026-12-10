-- ============================================================================
-- Order 8 (Purchase Management): purchase_payments
-- ============================================================================

CREATE TABLE IF NOT EXISTS purchase_payments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,
    supplier_id BIGINT NOT NULL,

    payment_number VARCHAR(50) NOT NULL,
    payment_date DATE NOT NULL DEFAULT CURRENT_DATE,

    payment_method VARCHAR(30) NOT NULL
        CHECK (payment_method IN (
            'cash',
            'upi',
            'card',
            'bank_transfer',
            'cheque',
            'other'
        )),

    amount NUMERIC(18,2) NOT NULL
        CHECK (amount > 0),

    reference_number VARCHAR(100),
    bank_account_id BIGINT,

    status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'posted', 'cancelled')),

    notes TEXT,
    created_by BIGINT,
    posted_by BIGINT,
    posted_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_purchase_payments_company_id UNIQUE (company_id, id),
    CONSTRAINT uq_purchase_payments_number UNIQUE (company_id, branch_id, payment_number),

    CONSTRAINT fk_purchase_payments_branch
        FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    CONSTRAINT fk_purchase_payments_supplier
        FOREIGN KEY (company_id, supplier_id)
        REFERENCES suppliers(company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_purchase_payments_supplier
    ON purchase_payments (company_id, supplier_id, payment_date DESC);

CREATE INDEX IF NOT EXISTS idx_purchase_payments_status
    ON purchase_payments (company_id, branch_id, status);
