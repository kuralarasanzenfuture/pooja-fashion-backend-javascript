-- ============================================================================
-- Migration 085: Company Barcode, Scanner & Label Printer Settings
-- ============================================================================

CREATE TABLE IF NOT EXISTS barcode_settings (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,

    enable_barcode_module BOOLEAN NOT NULL DEFAULT TRUE,
    auto_generate_on_variant_create BOOLEAN NOT NULL DEFAULT TRUE,
    allow_duplicate_barcode BOOLEAN NOT NULL DEFAULT FALSE,
    enforce_single_primary_barcode BOOLEAN NOT NULL DEFAULT TRUE,

    default_barcode_type VARCHAR(30) NOT NULL DEFAULT 'INTERNAL',
    barcode_prefix VARCHAR(20) NOT NULL DEFAULT '890',
    code_length SMALLINT NOT NULL DEFAULT 13
        CHECK (code_length BETWEEN 6 AND 64),

    default_barcode_template_id BIGINT,
    default_label_template_id BIGINT,
    default_preset_id VARCHAR(60) NOT NULL DEFAULT 'roll_50x25',
    default_print_target VARCHAR(16) NOT NULL DEFAULT 'sheet'
        CHECK (default_print_target IN ('sheet', 'roll')),
    printer_dpi SMALLINT NOT NULL DEFAULT 203
        CHECK (printer_dpi IN (150, 203, 300, 600)),

    default_price_group VARCHAR(20) NOT NULL DEFAULT 'RETAIL'
        CHECK (default_price_group IN ('RETAIL', 'WHOLESALE', 'MRP', 'MIN_SELLING', 'NONE')),
    custom_business_name VARCHAR(120),
    default_qty_per_variant INTEGER NOT NULL DEFAULT 10
        CHECK (default_qty_per_variant BETWEEN 1 AND 5000),

    pos_scan_sound_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    pos_auto_focus_scanner BOOLEAN NOT NULL DEFAULT TRUE,
    pos_scan_enter_submit BOOLEAN NOT NULL DEFAULT TRUE,

    show_price_on_label BOOLEAN NOT NULL DEFAULT TRUE,
    show_variation_on_label BOOLEAN NOT NULL DEFAULT TRUE,
    show_sku_on_label BOOLEAN NOT NULL DEFAULT FALSE,
    show_qr_on_label BOOLEAN NOT NULL DEFAULT FALSE,

    updated_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_barcode_settings_company FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE,
    CONSTRAINT fk_barcode_settings_bc_tpl FOREIGN KEY (default_barcode_template_id) REFERENCES barcode_templates (id) ON DELETE SET NULL,
    CONSTRAINT fk_barcode_settings_lbl_tpl FOREIGN KEY (default_label_template_id) REFERENCES label_templates (id) ON DELETE SET NULL,
    UNIQUE (company_id)
);
