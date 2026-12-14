-- ============================================================================
-- Migration 083: Barcode Label Sheet & Thermal Tag Layout Templates
-- ============================================================================

CREATE TABLE IF NOT EXISTS label_templates (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,

    template_code VARCHAR(50) NOT NULL,
    template_name VARCHAR(140) NOT NULL,
    category VARCHAR(30) NOT NULL DEFAULT 'custom'
        CHECK (category IN ('recommended', 'thermal', 'multi_roll', 'a4', 'custom')),

    preset_id VARCHAR(60) NOT NULL DEFAULT 'roll_50x25',
    print_target VARCHAR(16) NOT NULL DEFAULT 'sheet'
        CHECK (print_target IN ('sheet', 'roll')),

    label_width_mm NUMERIC(6,2) NOT NULL DEFAULT 50
        CHECK (label_width_mm BETWEEN 10 AND 210),
    label_height_mm NUMERIC(6,2) NOT NULL DEFAULT 25
        CHECK (label_height_mm BETWEEN 8 AND 297),
    cols SMALLINT NOT NULL DEFAULT 1
        CHECK (cols BETWEEN 1 AND 12),
    rows SMALLINT NOT NULL DEFAULT 1
        CHECK (rows BETWEEN 1 AND 24),
    gap_mm NUMERIC(5,2) NOT NULL DEFAULT 2
        CHECK (gap_mm BETWEEN 0 AND 20),
    page_margin_mm NUMERIC(5,2) NOT NULL DEFAULT 6
        CHECK (page_margin_mm BETWEEN 0 AND 30),

    price_group VARCHAR(20) NOT NULL DEFAULT 'RETAIL'
        CHECK (price_group IN ('RETAIL', 'WHOLESALE', 'MRP', 'MIN_SELLING', 'NONE')),

    show_business_image BOOLEAN NOT NULL DEFAULT FALSE,
    business_image_size SMALLINT NOT NULL DEFAULT 20,
    image_source VARCHAR(24) NOT NULL DEFAULT 'company_logo'
        CHECK (image_source IN ('company_logo', 'product_image')),

    show_barcode BOOLEAN NOT NULL DEFAULT TRUE,
    barcode_height SMALLINT NOT NULL DEFAULT 26,
    show_qr_code BOOLEAN NOT NULL DEFAULT FALSE,
    qr_size SMALLINT NOT NULL DEFAULT 34,

    show_product_name BOOLEAN NOT NULL DEFAULT TRUE,
    product_name_size SMALLINT NOT NULL DEFAULT 9,
    show_sku BOOLEAN NOT NULL DEFAULT FALSE,
    sku_size SMALLINT NOT NULL DEFAULT 8,
    show_variation BOOLEAN NOT NULL DEFAULT TRUE,
    variation_size SMALLINT NOT NULL DEFAULT 8,
    show_price BOOLEAN NOT NULL DEFAULT TRUE,
    price_size SMALLINT NOT NULL DEFAULT 10,

    show_business_name BOOLEAN NOT NULL DEFAULT TRUE,
    business_name_size SMALLINT NOT NULL DEFAULT 9,
    custom_business_name VARCHAR(120),
    show_packing_date BOOLEAN NOT NULL DEFAULT FALSE,
    packing_date_size SMALLINT NOT NULL DEFAULT 8,
    show_label_border BOOLEAN NOT NULL DEFAULT TRUE,

    is_recommended BOOLEAN NOT NULL DEFAULT FALSE,
    is_first_choice BOOLEAN NOT NULL DEFAULT FALSE,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    notes TEXT,

    created_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_label_templates_company FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE,
    UNIQUE (company_id, template_code)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_label_templates_default_company
    ON label_templates (company_id)
    WHERE is_default = TRUE;

CREATE INDEX IF NOT EXISTS idx_label_templates_company
    ON label_templates (company_id, is_active, category);
