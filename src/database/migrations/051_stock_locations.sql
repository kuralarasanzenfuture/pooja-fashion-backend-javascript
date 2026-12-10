-- ============================================================================
-- Order 1 (Stock Management): stock_locations
-- Also ensures composite unique keys on prerequisite master tables (branches, units, product_variants).
-- ============================================================================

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

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        WHERE t.relname = 'units'
          AND c.contype IN ('u', 'p')
          AND c.conname = 'uq_units_company_id'
    ) THEN
        ALTER TABLE units
            ADD CONSTRAINT uq_units_company_id UNIQUE (company_id, id);
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        WHERE t.relname = 'product_variants'
          AND c.contype IN ('u', 'p')
          AND c.conname = 'uq_product_variants_company_product_id'
    ) THEN
        ALTER TABLE product_variants
            ADD CONSTRAINT uq_product_variants_company_product_id UNIQUE (company_id, product_id, id);
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS stock_locations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,

    location_code VARCHAR(50) NOT NULL,
    location_name VARCHAR(150) NOT NULL,

    location_type VARCHAR(30) NOT NULL
        CHECK (location_type IN (
            'shop',
            'warehouse',
            'damaged',
            'quarantine',
            'transit'
        )),

    description TEXT,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_by BIGINT,
    updated_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_stock_locations_company_id UNIQUE (company_id, id),
    CONSTRAINT uq_stock_locations_branch_code UNIQUE (company_id, branch_id, location_code),

    CONSTRAINT fk_stock_locations_company
        FOREIGN KEY (company_id)
        REFERENCES companies(id),

    CONSTRAINT fk_stock_locations_branch
        FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_stock_locations_default_branch
    ON stock_locations (company_id, branch_id)
    WHERE is_default = TRUE AND is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_stock_locations_branch
    ON stock_locations (company_id, branch_id, is_active);

CREATE INDEX IF NOT EXISTS idx_stock_locations_type
    ON stock_locations (company_id, location_type);
