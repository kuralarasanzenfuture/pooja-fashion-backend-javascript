-- ============================================================================
-- Table 4: customer_contacts
-- Stores multiple contact persons for business and VIP customers.
-- ============================================================================

CREATE TABLE IF NOT EXISTS customer_contacts (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    customer_id BIGINT NOT NULL,

    contact_name VARCHAR(150) NOT NULL,
    designation VARCHAR(100),

    phone VARCHAR(20),
    alternate_phone VARCHAR(20),
    email VARCHAR(150),

    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_customer_contacts_customer
        FOREIGN KEY (company_id, customer_id)
        REFERENCES customers(company_id, id)
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_customer_contacts_customer
    ON customer_contacts(company_id, customer_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_customer_primary_contact
    ON customer_contacts(company_id, customer_id)
    WHERE is_primary = TRUE AND is_active = TRUE;

