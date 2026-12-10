-- ============================================================================
-- Order 10 (Purchase Management): purchase_returns
-- ============================================================================

CREATE TABLE IF NOT EXISTS purchase_returns (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,
    supplier_id BIGINT NOT NULL,

    purchase_invoice_id BIGINT NOT NULL,

    return_number VARCHAR(50) NOT NULL,
    supplier_credit_note_number VARCHAR(100),
    return_date DATE NOT NULL DEFAULT CURRENT_DATE,

    reason TEXT,

    settlement_type VARCHAR(30) NOT NULL DEFAULT 'supplier_credit'
        CHECK (settlement_type IN (
            'supplier_credit',
            'refund',
            'replacement'
        )),

    status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'posted', 'cancelled')),

    subtotal NUMERIC(18,2) NOT NULL DEFAULT 0,
    tax_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    grand_total NUMERIC(18,2) NOT NULL DEFAULT 0,

    posted_by BIGINT,
    posted_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_purchase_returns_company_id UNIQUE (company_id, id),
    CONSTRAINT uq_purchase_returns_number UNIQUE (company_id, branch_id, return_number),

    CONSTRAINT fk_purchase_returns_branch
        FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    CONSTRAINT fk_purchase_returns_supplier
        FOREIGN KEY (company_id, supplier_id)
        REFERENCES suppliers(company_id, id),

    CONSTRAINT fk_purchase_returns_invoice
        FOREIGN KEY (company_id, purchase_invoice_id)
        REFERENCES purchase_invoices(company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_purchase_returns_supplier
    ON purchase_returns (company_id, supplier_id, return_date DESC);

CREATE INDEX IF NOT EXISTS idx_purchase_returns_invoice
    ON purchase_returns (company_id, purchase_invoice_id);
