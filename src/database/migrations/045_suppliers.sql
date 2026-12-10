-- ============================================================================
-- Table 2: suppliers
-- Main supplier master table covering wholesale, manufacturer & distributor vendors.
-- ============================================================================

CREATE TABLE IF NOT EXISTS suppliers (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    company_id BIGINT NOT NULL,
    supplier_group_id BIGINT,

    supplier_code VARCHAR(50) NOT NULL,

    supplier_type VARCHAR(20) NOT NULL DEFAULT 'business',

    supplier_name VARCHAR(200) NOT NULL,
    display_name VARCHAR(200),

    contact_person VARCHAR(150),

    phone VARCHAR(20),
    alternate_phone VARCHAR(20),
    email VARCHAR(150),
    website VARCHAR(255),

    gst_registration_type VARCHAR(30) NOT NULL DEFAULT 'unregistered',
    gstin VARCHAR(15),
    pan_number VARCHAR(10),

    credit_limit NUMERIC(18, 2) NOT NULL DEFAULT 0,
    credit_days INTEGER NOT NULL DEFAULT 0,

    opening_balance NUMERIC(18, 2) NOT NULL DEFAULT 0,

    opening_balance_type VARCHAR(20) NOT NULL DEFAULT 'payable',

    notes TEXT,

    status VARCHAR(20) NOT NULL DEFAULT 'active',

    created_by BIGINT,
    updated_by BIGINT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_suppliers_company_id
        UNIQUE (company_id, id),

    CONSTRAINT uq_suppliers_code
        UNIQUE (company_id, supplier_code),

    CONSTRAINT fk_suppliers_company
        FOREIGN KEY (company_id)
        REFERENCES companies(id),

    CONSTRAINT fk_suppliers_group
        FOREIGN KEY (company_id, supplier_group_id)
        REFERENCES supplier_groups(company_id, id),

    CONSTRAINT fk_suppliers_created_by
        FOREIGN KEY (company_id, created_by)
        REFERENCES users(company_id, id),

    CONSTRAINT fk_suppliers_updated_by
        FOREIGN KEY (company_id, updated_by)
        REFERENCES users(company_id, id),

    CONSTRAINT chk_suppliers_type
        CHECK (supplier_type IN ('individual', 'business')),

    CONSTRAINT chk_suppliers_gst_type
        CHECK (
            gst_registration_type IN (
                'regular',
                'composition',
                'unregistered',
                'consumer',
                'other'
            )
        ),

    CONSTRAINT chk_suppliers_credit_limit
        CHECK (credit_limit >= 0),

    CONSTRAINT chk_suppliers_credit_days
        CHECK (credit_days >= 0),

    CONSTRAINT chk_suppliers_opening_balance
        CHECK (opening_balance >= 0),

    CONSTRAINT chk_suppliers_opening_balance_type
        CHECK (opening_balance_type IN ('payable', 'advance')),

    CONSTRAINT chk_suppliers_status
        CHECK (status IN ('active', 'inactive', 'blocked'))
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_suppliers_gstin
    ON suppliers(company_id, gstin)
    WHERE gstin IS NOT NULL AND gstin <> '';

CREATE INDEX IF NOT EXISTS idx_suppliers_group
    ON suppliers(company_id, supplier_group_id);

CREATE INDEX IF NOT EXISTS idx_suppliers_name
    ON suppliers(company_id, supplier_name);

CREATE INDEX IF NOT EXISTS idx_suppliers_phone
    ON suppliers(company_id, phone);

CREATE INDEX IF NOT EXISTS idx_suppliers_status
    ON suppliers(company_id, status);

