-- ============================================================================
-- Table 3: customer_addresses
-- Stores multiple billing and shipping addresses per customer.
-- ============================================================================

CREATE TABLE IF NOT EXISTS customer_addresses (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    customer_id BIGINT NOT NULL,

    address_type VARCHAR(20) NOT NULL DEFAULT 'both',
    address_name VARCHAR(100),

    contact_person VARCHAR(150),
    phone VARCHAR(20),

    address_line1 VARCHAR(255) NOT NULL,
    address_line2 VARCHAR(255),

    landmark VARCHAR(150),
    city VARCHAR(100) NOT NULL,
    district VARCHAR(100),
    state VARCHAR(100) NOT NULL,
    state_code VARCHAR(2),
    postal_code VARCHAR(10),
    country VARCHAR(100) NOT NULL DEFAULT 'India',

    is_default_billing BOOLEAN NOT NULL DEFAULT FALSE,
    is_default_shipping BOOLEAN NOT NULL DEFAULT FALSE,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_customer_addresses_customer
        FOREIGN KEY (company_id, customer_id)
        REFERENCES customers(company_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_customer_addresses_type
        CHECK (address_type IN ('billing', 'shipping', 'both'))
);

CREATE INDEX IF NOT EXISTS idx_customer_addresses_customer
    ON customer_addresses(company_id, customer_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_default_billing
    ON customer_addresses(company_id, customer_id)
    WHERE is_default_billing = TRUE AND is_active = TRUE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_default_shipping
    ON customer_addresses(company_id, customer_id)
    WHERE is_default_shipping = TRUE AND is_active = TRUE;

