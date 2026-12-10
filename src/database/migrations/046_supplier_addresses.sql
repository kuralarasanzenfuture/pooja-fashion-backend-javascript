-- ============================================================================
-- Table 3: supplier_addresses
-- Stores office, billing, and warehouse addresses per supplier.
-- ============================================================================

CREATE TABLE IF NOT EXISTS supplier_addresses (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    company_id BIGINT NOT NULL,
    supplier_id BIGINT NOT NULL,

    address_type VARCHAR(20) NOT NULL DEFAULT 'office',
    address_name VARCHAR(100),

    contact_person VARCHAR(150),
    phone VARCHAR(20),

    address_line1 VARCHAR(255) NOT NULL,
    address_line2 VARCHAR(255),

    city VARCHAR(100),
    district VARCHAR(100),
    state VARCHAR(100),
    state_code VARCHAR(10),

    postal_code VARCHAR(15),
    country VARCHAR(100) NOT NULL DEFAULT 'India',

    is_default_billing BOOLEAN NOT NULL DEFAULT FALSE,
    is_default_shipping BOOLEAN NOT NULL DEFAULT FALSE,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_supplier_addresses_supplier
        FOREIGN KEY (company_id, supplier_id)
        REFERENCES suppliers(company_id, id),

    CONSTRAINT chk_supplier_addresses_type
        CHECK (
            address_type IN ('office', 'billing', 'warehouse', 'both')
        )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_supplier_default_billing
    ON supplier_addresses(company_id, supplier_id)
    WHERE is_default_billing = TRUE AND is_active = TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_supplier_default_shipping
    ON supplier_addresses(company_id, supplier_id)
    WHERE is_default_shipping = TRUE AND is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_supplier_addresses_supplier
    ON supplier_addresses(company_id, supplier_id);

