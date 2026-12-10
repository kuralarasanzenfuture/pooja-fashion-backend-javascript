-- ============================================================================
-- Table 7: supplier_transactions
-- Immutable debit/credit supplier ledger.
-- Credit increases payable owed to supplier; Debit reduces payable (payments/returns/advance).
-- Supplier Outstanding Payable = SUM(credit_amount - debit_amount).
-- ============================================================================

-- Ensure composite unique key exists on branches(company_id, id)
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

CREATE TABLE IF NOT EXISTS supplier_transactions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,
    supplier_id BIGINT NOT NULL,

    transaction_no VARCHAR(50) NOT NULL,
    transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,

    transaction_type VARCHAR(30) NOT NULL,

    reference_type VARCHAR(30),
    reference_id BIGINT,
    reference_no VARCHAR(100),

    debit_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
    credit_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,

    description TEXT,

    created_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_supplier_transactions_company_id
        UNIQUE (company_id, id),

    CONSTRAINT uq_supplier_transactions_number
        UNIQUE (company_id, branch_id, transaction_no),

    CONSTRAINT fk_supplier_transactions_company
        FOREIGN KEY (company_id)
        REFERENCES companies(id),

    CONSTRAINT fk_supplier_transactions_branch
        FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    CONSTRAINT fk_supplier_transactions_supplier
        FOREIGN KEY (company_id, supplier_id)
        REFERENCES suppliers(company_id, id),

    CONSTRAINT fk_supplier_transactions_created_by
        FOREIGN KEY (company_id, created_by)
        REFERENCES users(company_id, id),

    CONSTRAINT chk_supplier_transactions_type
        CHECK (
            transaction_type IN (
                'opening_balance',
                'purchase',
                'payment',
                'purchase_return',
                'adjustment',
                'debit_note',
                'credit_note'
            )
        ),

    CONSTRAINT chk_supplier_transactions_amounts
        CHECK (
            debit_amount >= 0
            AND credit_amount >= 0
            AND NOT (
                debit_amount > 0 AND credit_amount > 0
            )
            AND (
                debit_amount > 0 OR credit_amount > 0
            )
        )
);

CREATE INDEX IF NOT EXISTS idx_supplier_transactions_supplier_date
    ON supplier_transactions(
        company_id,
        supplier_id,
        transaction_date
    );

CREATE INDEX IF NOT EXISTS idx_supplier_transactions_branch_date
    ON supplier_transactions(
        company_id,
        branch_id,
        transaction_date
    );

CREATE INDEX IF NOT EXISTS idx_supplier_transactions_reference
    ON supplier_transactions(
        company_id,
        reference_type,
        reference_id
    );

