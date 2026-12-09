-- ============================================================================
-- Table 5: customer_documents
-- Stores document metadata and storage file references (GST, PAN, KYC, etc.).
-- ============================================================================

CREATE TABLE IF NOT EXISTS customer_documents (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    customer_id BIGINT NOT NULL,

    document_type VARCHAR(50) NOT NULL,
    document_number VARCHAR(100),

    file_name VARCHAR(255) NOT NULL,
    file_key TEXT NOT NULL,
    file_url TEXT,
    mime_type VARCHAR(100),
    file_size BIGINT,

    remarks TEXT,

    uploaded_by BIGINT,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_customer_documents_customer
        FOREIGN KEY (company_id, customer_id)
        REFERENCES customers(company_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_customer_documents_file_size
        CHECK (file_size IS NULL OR file_size >= 0)
);

CREATE INDEX IF NOT EXISTS idx_customer_documents_customer
    ON customer_documents(company_id, customer_id);

