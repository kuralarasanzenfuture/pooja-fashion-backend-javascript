-- ============================================================================
-- Table 6: supplier_documents
-- Stores supplier KYC/compliance document metadata (GST, PAN, agreements, licenses).
-- ============================================================================

CREATE TABLE IF NOT EXISTS supplier_documents (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    company_id BIGINT NOT NULL,
    supplier_id BIGINT NOT NULL,

    document_type VARCHAR(30) NOT NULL,
    document_number VARCHAR(100),

    file_name VARCHAR(255) NOT NULL,
    file_key VARCHAR(500) NOT NULL,
    file_url TEXT,

    mime_type VARCHAR(100),
    file_size BIGINT,

    expiry_date DATE,

    uploaded_by BIGINT,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_supplier_documents_supplier
        FOREIGN KEY (company_id, supplier_id)
        REFERENCES suppliers(company_id, id),

    CONSTRAINT fk_supplier_documents_uploaded_by
        FOREIGN KEY (company_id, uploaded_by)
        REFERENCES users(company_id, id),

    CONSTRAINT chk_supplier_document_type
        CHECK (
            document_type IN (
                'gst',
                'pan',
                'agreement',
                'license',
                'other'
            )
        ),

    CONSTRAINT chk_supplier_document_file_size
        CHECK (file_size IS NULL OR file_size >= 0)
);

CREATE INDEX IF NOT EXISTS idx_supplier_documents_supplier
    ON supplier_documents(company_id, supplier_id);

CREATE INDEX IF NOT EXISTS idx_supplier_documents_type
    ON supplier_documents(company_id, document_type);

