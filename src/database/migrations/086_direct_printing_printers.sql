-- ============================================================================
-- Migration 086: Direct Barcode Label Printing, Discovered Printers & Statuses
-- ============================================================================

CREATE TABLE IF NOT EXISTS barcode_printers (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,

    printer_code VARCHAR(50) NOT NULL,
    printer_name VARCHAR(180) NOT NULL,
    os_printer_name VARCHAR(180),
    manufacturer VARCHAR(100),
    model_name VARCHAR(140),
    driver_name VARCHAR(180),
    port_name VARCHAR(120),

    connection_type VARCHAR(24) NOT NULL DEFAULT 'USB'
        CHECK (connection_type IN ('USB', 'LAN', 'WIFI', 'WINDOWS_QUEUE', 'VIRTUAL', 'UNKNOWN')),
    ip_address VARCHAR(64),
    port INTEGER DEFAULT 9100
        CHECK (port IS NULL OR (port BETWEEN 1 AND 65535)),
    command_language VARCHAR(24) NOT NULL DEFAULT 'AUTO'
        CHECK (command_language IN ('AUTO', 'TSPL', 'ZPL', 'ESCPOS', 'GDI_A4', 'RAW', 'UNSUPPORTED')),
    paper_mode VARCHAR(16) NOT NULL DEFAULT 'roll'
        CHECK (paper_mode IN ('roll', 'sheet')),

    dpi SMALLINT NOT NULL DEFAULT 203
        CHECK (dpi IN (150, 203, 300, 600)),
    default_width_mm NUMERIC(6,2) DEFAULT 50,
    default_height_mm NUMERIC(6,2) DEFAULT 30,
    default_gap_mm NUMERIC(6,2) DEFAULT 2,
    print_density SMALLINT NOT NULL DEFAULT 8
        CHECK (print_density BETWEEN 1 AND 15),
    print_speed SMALLINT NOT NULL DEFAULT 4
        CHECK (print_speed BETWEEN 1 AND 12),
    orientation VARCHAR(16) NOT NULL DEFAULT 'portrait'
        CHECK (orientation IN ('portrait', 'landscape')),

    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    supports_paper_status BOOLEAN NOT NULL DEFAULT FALSE,
    capabilities_json JSONB NOT NULL DEFAULT '{}'::jsonb,

    last_status VARCHAR(32) NOT NULL DEFAULT 'Disconnected',
    last_error_message TEXT,
    last_seen_at TIMESTAMPTZ,

    created_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_barcode_printers_company FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE,
    UNIQUE (company_id, printer_code)
);

CREATE INDEX IF NOT EXISTS idx_barcode_printers_company
    ON barcode_printers (company_id, is_default DESC, is_active DESC, id ASC);

-- Extend barcode_settings with Direct Print Service defaults
ALTER TABLE barcode_settings
    ADD COLUMN IF NOT EXISTS default_printer_id BIGINT REFERENCES barcode_printers (id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS local_print_service_url VARCHAR(255) NOT NULL DEFAULT 'http://127.0.0.1:17890',
    ADD COLUMN IF NOT EXISTS prefer_direct_print BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS print_density SMALLINT NOT NULL DEFAULT 8,
    ADD COLUMN IF NOT EXISTS default_command_language VARCHAR(24) NOT NULL DEFAULT 'AUTO';

-- Extend barcode_print_jobs status constraint + direct printer job telemetry columns
DO $$
DECLARE
    con RECORD;
BEGIN
    FOR con IN
        SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        WHERE t.relname = 'barcode_print_jobs'
          AND c.contype = 'c'
          AND pg_get_constraintdef(c.oid) ILIKE '%status%'
    LOOP
        EXECUTE format('ALTER TABLE barcode_print_jobs DROP CONSTRAINT %I', con.conname);
    END LOOP;
END $$;

ALTER TABLE barcode_print_jobs
    ADD CONSTRAINT chk_barcode_print_jobs_status CHECK (
        status IN (
            'created',
            'validating',
            'queued',
            'submitted',
            'printing',
            'completed',
            'partially_completed',
            'failed',
            'cancelled',
            'reprinted'
        )
    );

ALTER TABLE barcode_print_jobs
    ADD COLUMN IF NOT EXISTS external_job_id VARCHAR(80),
    ADD COLUMN IF NOT EXISTS printer_id BIGINT REFERENCES barcode_printers (id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS printer_name VARCHAR(180),
    ADD COLUMN IF NOT EXISTS printer_connection_type VARCHAR(30),
    ADD COLUMN IF NOT EXISTS command_language VARCHAR(30),
    ADD COLUMN IF NOT EXISTS print_channel VARCHAR(24) NOT NULL DEFAULT 'browser',
    ADD COLUMN IF NOT EXISTS label_width_mm NUMERIC(6,2),
    ADD COLUMN IF NOT EXISTS label_height_mm NUMERIC(6,2),
    ADD COLUMN IF NOT EXISTS submitted_labels INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS completed_labels INTEGER,
    ADD COLUMN IF NOT EXISTS failed_labels INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS error_message TEXT,
    ADD COLUMN IF NOT EXISTS spooler_meta JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_barcode_print_jobs_printer
    ON barcode_print_jobs (printer_id);

CREATE INDEX IF NOT EXISTS idx_barcode_print_jobs_ext
    ON barcode_print_jobs (external_job_id);
