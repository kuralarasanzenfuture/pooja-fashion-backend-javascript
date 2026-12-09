-- ============================================================================
-- Table 2: customers
-- Main customer master table covering retail, wholesale, individual, and business customers.
-- ============================================================================

CREATE TABLE IF NOT EXISTS customers (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    customer_group_id BIGINT,

    customer_code VARCHAR(50) NOT NULL,

    customer_type VARCHAR(20) NOT NULL DEFAULT 'individual',

    first_name VARCHAR(100),
    last_name VARCHAR(100),
    business_name VARCHAR(200),
    display_name VARCHAR(200) NOT NULL,

    phone VARCHAR(20),
    alternate_phone VARCHAR(20),
    email VARCHAR(150),

    gender VARCHAR(20),
    date_of_birth DATE,
    anniversary_date DATE,

    gst_registration_type VARCHAR(30) NOT NULL DEFAULT 'unregistered',
    gstin VARCHAR(15),
    pan_number VARCHAR(10),

    credit_limit NUMERIC(18,2) NOT NULL DEFAULT 0,
    credit_days INTEGER NOT NULL DEFAULT 0,

    notes TEXT,

    status VARCHAR(20) NOT NULL DEFAULT 'active',

    created_by BIGINT,
    updated_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_customers_company_id
        UNIQUE (company_id, id),

    CONSTRAINT uq_customers_code
        UNIQUE (company_id, customer_code),

    CONSTRAINT fk_customers_company
        FOREIGN KEY (company_id)
        REFERENCES companies(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_customers_group
        FOREIGN KEY (company_id, customer_group_id)
        REFERENCES customer_groups(company_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_customers_type
        CHECK (customer_type IN ('individual', 'business')),

    CONSTRAINT chk_customers_credit_limit
        CHECK (credit_limit >= 0),

    CONSTRAINT chk_customers_credit_days
        CHECK (credit_days >= 0),

    CONSTRAINT chk_customers_status
        CHECK (status IN ('active', 'inactive', 'blocked')),

    CONSTRAINT chk_customers_gst_type
        CHECK (
            gst_registration_type IN (
                'unregistered',
                'regular',
                'composition',
                'consumer',
                'sez',
                'other'
            )
        ),

    CONSTRAINT chk_customers_gstin
        CHECK (
            gstin IS NULL OR
            gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'
        ),

    CONSTRAINT chk_customers_pan
        CHECK (
            pan_number IS NULL OR
            pan_number ~ '^[A-Z]{5}[0-9]{4}[A-Z]$'
        )
);

-- Customer listing and search indexes
CREATE INDEX IF NOT EXISTS idx_customers_company_status
    ON customers(company_id, status);

CREATE INDEX IF NOT EXISTS idx_customers_company_name
    ON customers(company_id, display_name);

CREATE INDEX IF NOT EXISTS idx_customers_company_phone
    ON customers(company_id, phone);

CREATE INDEX IF NOT EXISTS idx_customers_company_gstin
    ON customers(company_id, gstin)
    WHERE gstin IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_customers_company_group
    ON customers(company_id, customer_group_id);

