-- ============================================================================
-- Table 1: supplier_groups
-- Classifies suppliers (Wholesale, Manufacturer, Distributor) & default credit terms.
-- ============================================================================

-- Ensure composite unique key exists on users(company_id, id) for composite FKs
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        WHERE t.relname = 'users'
          AND c.contype IN ('u', 'p')
          AND c.conname = 'uq_users_company_id'
    ) THEN
        ALTER TABLE users
            ADD CONSTRAINT uq_users_company_id UNIQUE (company_id, id);
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS supplier_groups (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    company_id BIGINT NOT NULL,

    group_code VARCHAR(50) NOT NULL,
    group_name VARCHAR(150) NOT NULL,
    description TEXT,

    default_credit_limit NUMERIC(18, 2) NOT NULL DEFAULT 0,
    default_credit_days INTEGER NOT NULL DEFAULT 0,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_by BIGINT,
    updated_by BIGINT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_supplier_groups_company_id
        UNIQUE (company_id, id),

    CONSTRAINT uq_supplier_groups_code
        UNIQUE (company_id, group_code),

    CONSTRAINT fk_supplier_groups_company
        FOREIGN KEY (company_id)
        REFERENCES companies(id),

    CONSTRAINT fk_supplier_groups_created_by
        FOREIGN KEY (company_id, created_by)
        REFERENCES users(company_id, id),

    CONSTRAINT fk_supplier_groups_updated_by
        FOREIGN KEY (company_id, updated_by)
        REFERENCES users(company_id, id),

    CONSTRAINT chk_supplier_groups_credit_limit
        CHECK (default_credit_limit >= 0),

    CONSTRAINT chk_supplier_groups_credit_days
        CHECK (default_credit_days >= 0)
);

CREATE INDEX IF NOT EXISTS idx_supplier_groups_active
    ON supplier_groups(company_id, is_active);

