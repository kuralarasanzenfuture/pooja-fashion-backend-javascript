-- ============================================================================
-- Table 8: customer_receipt_allocations
-- Distributes a customer receipt across one or more sales invoices.
-- ============================================================================

CREATE TABLE IF NOT EXISTS customer_receipt_allocations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    customer_id BIGINT NOT NULL,

    receipt_id BIGINT NOT NULL,
    sales_id BIGINT NOT NULL,

    allocated_amount NUMERIC(18,2) NOT NULL,

    allocated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by BIGINT,

    CONSTRAINT fk_customer_receipt_allocations_receipt
        FOREIGN KEY (company_id, customer_id, receipt_id)
        REFERENCES customer_receipts(company_id, customer_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_customer_receipt_sales
        UNIQUE (receipt_id, sales_id),

    CONSTRAINT chk_customer_receipt_allocations_amount
        CHECK (allocated_amount > 0)

    -- Add the sales FK after creating the sales table:
    -- CONSTRAINT fk_customer_receipt_allocations_sales
    --     FOREIGN KEY (company_id, customer_id, sales_id)
    --     REFERENCES sales(company_id, customer_id, id)
    --     ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_customer_receipt_allocations_sales
    ON customer_receipt_allocations(company_id, sales_id);

CREATE INDEX IF NOT EXISTS idx_customer_receipt_allocations_receipt
    ON customer_receipt_allocations(company_id, receipt_id);

