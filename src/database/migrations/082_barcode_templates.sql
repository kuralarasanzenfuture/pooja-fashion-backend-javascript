-- ============================================================================
-- Migration 082: Barcode Symbology & Encoding Templates
-- ============================================================================

CREATE TABLE IF NOT EXISTS barcode_templates (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,

    template_code VARCHAR(40) NOT NULL,
    template_name VARCHAR(120) NOT NULL,
    barcode_type VARCHAR(30) NOT NULL DEFAULT 'INTERNAL'
        CHECK (barcode_type IN (
            'INTERNAL',
            'EAN13',
            'EAN',
            'UPC',
            'UPCA',
            'CODE128',
            'CODE39',
            'QR',
            'CUSTOM'
        )),

    prefix VARCHAR(20) NOT NULL DEFAULT '890',
    code_length SMALLINT NOT NULL DEFAULT 13
        CHECK (code_length BETWEEN 6 AND 64),
    padding_char VARCHAR(4) NOT NULL DEFAULT '0',
    separator VARCHAR(6) NOT NULL DEFAULT '',
    include_check_digit BOOLEAN NOT NULL DEFAULT TRUE,

    bar_width_px NUMERIC(4,2) NOT NULL DEFAULT 2.0
        CHECK (bar_width_px BETWEEN 1.0 AND 5.0),
    bar_height_px SMALLINT NOT NULL DEFAULT 36
        CHECK (bar_height_px BETWEEN 14 AND 120),
    font_size_px SMALLINT NOT NULL DEFAULT 11
        CHECK (font_size_px BETWEEN 6 AND 24),
    quiet_zone_px SMALLINT NOT NULL DEFAULT 8
        CHECK (quiet_zone_px BETWEEN 0 AND 30),

    show_human_readable BOOLEAN NOT NULL DEFAULT TRUE,
    text_align VARCHAR(16) NOT NULL DEFAULT 'center'
        CHECK (text_align IN ('left', 'center', 'right')),

    foreground_color VARCHAR(20) NOT NULL DEFAULT '#0f172a',
    background_color VARCHAR(20) NOT NULL DEFAULT '#ffffff',
    description TEXT,

    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_barcode_templates_company FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE,
    UNIQUE (company_id, template_code)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_barcode_templates_default_company
    ON barcode_templates (company_id)
    WHERE is_default = TRUE;

CREATE INDEX IF NOT EXISTS idx_barcode_templates_company
    ON barcode_templates (company_id, is_active, barcode_type);
