-- ============================================================================
-- Table 7: customer_receipts
-- Payments collected from customers against pending dues or advance balances.
-- ============================================================================

CREATE TABLE IF NOT EXISTS customer_receipts (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT,
    customer_id BIGINT NOT NULL,

    receipt_no VARCHAR(50) NOT NULL,
    receipt_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    amount NUMERIC(18,2) NOT NULL,
    payment_method VARCHAR(30) NOT NULL DEFAULT 'cash',

    reference_no VARCHAR(100),
    bank_name VARCHAR(150),
    cheque_no VARCHAR(50),
    cheque_date DATE,

    notes TEXT,

    status VARCHAR(20) NOT NULL DEFAULT 'posted',

    cancelled_at TIMESTAMPTZ,
    cancelled_by BIGINT,
    cancellation_reason TEXT,

    created_by BIGINT,
    updated_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_customer_receipts_company_id
        UNIQUE (company_id, id),

    CONSTRAINT uq_customer_receipts_company_customer_id
        UNIQUE (company_id, customer_id, id),

    CONSTRAINT uq_customer_receipts_no
        UNIQUE (company_id, receipt_no),

    CONSTRAINT fk_customer_receipts_customer
        FOREIGN KEY (company_id, customer_id)
        REFERENCES customers(company_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_customer_receipts_branch
        FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_customer_receipts_amount
        CHECK (amount > 0),

    CONSTRAINT chk_customer_receipts_method
        CHECK (
            payment_method IN (
                'cash',
                'upi',
                'card',
                'bank_transfer',
                'cheque',
                'neft',
                'rtgs',
                'imps',
                'wallet',
                'other'
            )
        ),

    CONSTRAINT chk_customer_receipts_status
        CHECK (status IN ('draft', 'posted', 'cancelled', 'reversed'))
);

CREATE INDEX IF NOT EXISTS idx_customer_receipts_customer_date
    ON customer_receipts(company_id, customer_id, receipt_date);

CREATE INDEX IF NOT EXISTS idx_customer_receipts_status
    ON customer_receipts(company_id, status);

