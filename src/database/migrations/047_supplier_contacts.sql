-- ============================================================================
-- Table 4: supplier_contacts
-- Stores multiple contact persons per supplier.
-- ============================================================================

CREATE TABLE IF NOT EXISTS supplier_contacts (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    company_id BIGINT NOT NULL,
    supplier_id BIGINT NOT NULL,

    contact_name VARCHAR(150) NOT NULL,
    designation VARCHAR(100),

    phone VARCHAR(20),
    alternate_phone VARCHAR(20),
    email VARCHAR(150),

    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_supplier_contacts_supplier
        FOREIGN KEY (company_id, supplier_id)
        REFERENCES suppliers(company_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_supplier_primary_contact
    ON supplier_contacts(company_id, supplier_id)
    WHERE is_primary = TRUE AND is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_supplier_contacts_supplier
    ON supplier_contacts(company_id, supplier_id);

