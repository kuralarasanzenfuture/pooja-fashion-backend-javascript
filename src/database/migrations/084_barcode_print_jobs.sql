-- ============================================================================
-- Migration 084: Barcode Print Jobs & Print History Line Items
-- ============================================================================

CREATE TABLE IF NOT EXISTS barcode_print_jobs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT,

    job_number VARCHAR(50) NOT NULL,
    label_template_id BIGINT,
    preset_id VARCHAR(60) NOT NULL DEFAULT 'roll_50x25',
    template_name VARCHAR(140) NOT NULL DEFAULT '50 × 25 mm — Barcode + price',
    print_target VARCHAR(16) NOT NULL DEFAULT 'sheet'
        CHECK (print_target IN ('sheet', 'roll')),
    paper_size_label VARCHAR(80),

    total_products INTEGER NOT NULL DEFAULT 0,
    total_labels INTEGER NOT NULL DEFAULT 0,
    total_sheets INTEGER NOT NULL DEFAULT 1,
    reprint_count INTEGER NOT NULL DEFAULT 0,

    price_group VARCHAR(20) NOT NULL DEFAULT 'RETAIL',
    business_name_snapshot VARCHAR(160),
    config_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,

    status VARCHAR(24) NOT NULL DEFAULT 'completed'
        CHECK (status IN ('completed', 'queued', 'reprinted', 'cancelled')),
    notes TEXT,

    printed_by BIGINT,
    printed_by_name VARCHAR(140),
    printed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_reprinted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_barcode_print_jobs_company FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE,
    CONSTRAINT fk_barcode_print_jobs_template FOREIGN KEY (label_template_id) REFERENCES label_templates (id) ON DELETE SET NULL,
    UNIQUE (company_id, job_number)
);

CREATE TABLE IF NOT EXISTS barcode_print_job_items (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    print_job_id BIGINT NOT NULL,

    product_id BIGINT,
    variant_id BIGINT,

    product_name_snapshot VARCHAR(200) NOT NULL,
    variant_name_snapshot VARCHAR(200),
    sku_snapshot VARCHAR(100),
    barcode_snapshot VARCHAR(120),
    barcode_type_snapshot VARCHAR(30) DEFAULT 'INTERNAL',

    quantity INTEGER NOT NULL DEFAULT 1
        CHECK (quantity > 0),
    price_group VARCHAR(20) NOT NULL DEFAULT 'RETAIL',
    unit_price_snapshot NUMERIC(18,2),
    mrp_snapshot NUMERIC(18,2),
    wholesale_price_snapshot NUMERIC(18,2),
    min_selling_price_snapshot NUMERIC(18,2),
    packing_date VARCHAR(30),
    image_url_snapshot TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_barcode_print_job_items_job FOREIGN KEY (print_job_id) REFERENCES barcode_print_jobs (id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_barcode_print_jobs_company_date
    ON barcode_print_jobs (company_id, printed_at DESC);

CREATE INDEX IF NOT EXISTS idx_barcode_print_jobs_status
    ON barcode_print_jobs (company_id, status);

CREATE INDEX IF NOT EXISTS idx_barcode_print_job_items_job
    ON barcode_print_job_items (print_job_id);
