-- ============================================================================
-- Order 9 (Purchase Management): purchase_payment_allocations
-- ============================================================================

CREATE TABLE IF NOT EXISTS purchase_payment_allocations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,

    purchase_payment_id BIGINT NOT NULL,
    purchase_invoice_id BIGINT NOT NULL,

    allocated_amount NUMERIC(18,2) NOT NULL
        CHECK (allocated_amount > 0),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_purchase_payment_alloc_pair UNIQUE (
        company_id,
        purchase_payment_id,
        purchase_invoice_id
    ),

    CONSTRAINT fk_ppa_payment
        FOREIGN KEY (company_id, purchase_payment_id)
        REFERENCES purchase_payments(company_id, id),

    CONSTRAINT fk_ppa_invoice
        FOREIGN KEY (company_id, purchase_invoice_id)
        REFERENCES purchase_invoices(company_id, id)
);

CREATE INDEX IF NOT EXISTS idx_ppa_invoice
    ON purchase_payment_allocations (company_id, purchase_invoice_id);
