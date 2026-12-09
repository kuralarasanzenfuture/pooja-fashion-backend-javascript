-- ============================================================================
-- Table 1: customer_groups
-- Used to classify customers (Retail, Wholesale, VIP) and define default credit terms.
-- ============================================================================

CREATE TABLE IF NOT EXISTS customer_groups (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,

    group_code VARCHAR(50) NOT NULL,
    group_name VARCHAR(100) NOT NULL,
    description TEXT,

    default_credit_limit NUMERIC(18,2) NOT NULL DEFAULT 0,
    default_credit_days INTEGER NOT NULL DEFAULT 0,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_by BIGINT,
    updated_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_customer_groups_company_id
        UNIQUE (company_id, id),

    CONSTRAINT uq_customer_groups_code
        UNIQUE (company_id, group_code),

    CONSTRAINT chk_customer_groups_credit_limit
        CHECK (default_credit_limit >= 0),

    CONSTRAINT chk_customer_groups_credit_days
        CHECK (default_credit_days >= 0),

    CONSTRAINT fk_customer_groups_company
        FOREIGN KEY (company_id)
        REFERENCES companies(id)
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_customer_groups_company_active
    ON customer_groups(company_id, is_active);

CREATE INDEX IF NOT EXISTS idx_customer_groups_company_name
    ON customer_groups(company_id, group_name);

