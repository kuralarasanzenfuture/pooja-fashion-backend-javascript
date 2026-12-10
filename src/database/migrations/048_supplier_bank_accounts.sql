-- ============================================================================
-- Table 5: supplier_bank_accounts
-- Stores bank account and UPI payment settlement details for suppliers.
-- ============================================================================

CREATE TABLE IF NOT EXISTS supplier_bank_accounts (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    company_id BIGINT NOT NULL,
    supplier_id BIGINT NOT NULL,

    bank_name VARCHAR(150) NOT NULL,
    branch_name VARCHAR(150),

    account_holder_name VARCHAR(150) NOT NULL,
    account_number VARCHAR(50) NOT NULL,

    account_type VARCHAR(20) NOT NULL DEFAULT 'current',

    ifsc_code VARCHAR(11),
    upi_id VARCHAR(150),

    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_supplier_bank_accounts_supplier
        FOREIGN KEY (company_id, supplier_id)
        REFERENCES suppliers(company_id, id),

    CONSTRAINT chk_supplier_bank_account_type
        CHECK (
            account_type IN ('current', 'savings', 'other')
        )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_supplier_primary_bank
    ON supplier_bank_accounts(company_id, supplier_id)
    WHERE is_primary = TRUE AND is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_supplier_bank_accounts_supplier
    ON supplier_bank_accounts(company_id, supplier_id);

