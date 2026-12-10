-- ============================================================================
-- Order 6 (Purchase Management): purchase_invoices
-- ============================================================================

CREATE TABLE IF NOT EXISTS purchase_invoices (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,
    supplier_id BIGINT NOT NULL,

    purchase_order_id BIGINT,
    goods_receipt_id BIGINT,

    invoice_number VARCHAR(50) NOT NULL,
    supplier_invoice_number VARCHAR(100) NOT NULL,

    invoice_date DATE NOT NULL,
    due_date DATE,

    status VARCHAR(30) NOT NULL DEFAULT 'draft'
        CHECK (status IN (
            'draft',
            'posted',
            'partially_paid',
            'paid',
            'cancelled'
        )),

    subtotal NUMERIC(18,2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(18,2) NOT NULL DEFAULT 0,

    taxable_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    cgst_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    sgst_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    igst_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    cess_amount NUMERIC(18,2) NOT NULL DEFAULT 0,

    freight_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    other_charges NUMERIC(18,2) NOT NULL DEFAULT 0,
    round_off NUMERIC(18,2) NOT NULL DEFAULT 0,

    grand_total NUMERIC(18,2) NOT NULL DEFAULT 0,

    notes TEXT,
    posted_by BIGINT,
    posted_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_purchase_invoices_company_id UNIQUE (company_id, id),
    CONSTRAINT uq_purchase_invoices_number UNIQUE (company_id, branch_id, invoice_number),
    CONSTRAINT uq_purchase_invoices_supplier_inv UNIQUE (company_id, supplier_id, supplier_invoice_number),

    CONSTRAINT fk_purchase_invoices_branch
        FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    CONSTRAINT fk_purchase_invoices_supplier
        FOREIGN KEY (company_id, supplier_id)
        REFERENCES suppliers(company_id, id),

    CONSTRAINT fk_purchase_invoices_po
        FOREIGN KEY (company_id, purchase_order_id)
        REFERENCES purchase_orders(company_id, id),

    CONSTRAINT fk_purchase_invoices_grn
        FOREIGN KEY (company_id, goods_receipt_id)
        REFERENCES goods_receipts(company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_purchase_invoices_supplier
    ON purchase_invoices (company_id, supplier_id, invoice_date DESC);

CREATE INDEX IF NOT EXISTS idx_purchase_invoices_status
    ON purchase_invoices (company_id, branch_id, status);

CREATE INDEX IF NOT EXISTS idx_purchase_invoices_grn
    ON purchase_invoices (company_id, goods_receipt_id);
