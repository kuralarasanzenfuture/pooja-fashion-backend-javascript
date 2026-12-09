-- ============================================================================
-- Table 6: customer_transactions
-- Immutable debit/credit customer ledger supporting opening balances, sales,
-- invoice-time payments (sale_payment), receipts, returns, and adjustments.
-- ============================================================================

-- Ensure composite unique key exists on branches(company_id, id) for composite FKs
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        WHERE t.relname = 'branches'
          AND c.contype IN ('u', 'p')
          AND c.conname = 'uq_branches_company_id'
    ) THEN
        ALTER TABLE branches
            ADD CONSTRAINT uq_branches_company_id UNIQUE (company_id, id);
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS customer_transactions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT,

    customer_id BIGINT NOT NULL,

    transaction_no VARCHAR(50) NOT NULL,
    transaction_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    transaction_type VARCHAR(30) NOT NULL,

    reference_type VARCHAR(50),
    reference_id BIGINT,
    reference_no VARCHAR(100),

    debit_amount NUMERIC(18,2) NOT NULL DEFAULT 0,
    credit_amount NUMERIC(18,2) NOT NULL DEFAULT 0,

    description TEXT,

    created_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_customer_transactions_no
        UNIQUE (company_id, transaction_no),

    CONSTRAINT fk_customer_transactions_customer
        FOREIGN KEY (company_id, customer_id)
        REFERENCES customers(company_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_customer_transactions_branch
        FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_customer_transactions_type
        CHECK (
            transaction_type IN (
                'opening_balance',
                'sale',
                'sale_payment',
                'receipt',
                'sales_return',
                'credit_note',
                'debit_note',
                'adjustment'
            )
        ),

    CONSTRAINT chk_customer_transactions_amount
        CHECK (
            debit_amount >= 0
            AND credit_amount >= 0
            AND (
                (debit_amount > 0 AND credit_amount = 0)
                OR
                (credit_amount > 0 AND debit_amount = 0)
            )
        )
);

CREATE INDEX IF NOT EXISTS idx_customer_transactions_customer_date
    ON customer_transactions(company_id, customer_id, transaction_date, id);

CREATE INDEX IF NOT EXISTS idx_customer_transactions_reference
    ON customer_transactions(company_id, reference_type, reference_id);

