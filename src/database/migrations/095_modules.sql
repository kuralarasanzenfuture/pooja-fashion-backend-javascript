-- ============================================================================
-- Migration 095: System Modules Hierarchy (src/modules/permissions/modules)
-- ============================================================================

CREATE TABLE IF NOT EXISTS modules (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    name VARCHAR(100) NOT NULL,
    code VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,

    parent_id BIGINT NULL,

    sort_order INTEGER NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_modules_parent
        FOREIGN KEY (parent_id)
        REFERENCES modules (id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT chk_modules_not_self_parent
        CHECK (parent_id IS NULL OR parent_id <> id),

    CONSTRAINT chk_modules_sort_order
        CHECK (sort_order >= 0),

    CONSTRAINT chk_modules_name_not_blank
        CHECK (BTRIM (name) <> ''),

    CONSTRAINT chk_modules_code_not_blank
        CHECK (BTRIM (code) <> '')
);

CREATE INDEX IF NOT EXISTS idx_modules_parent
    ON modules (parent_id);

CREATE INDEX IF NOT EXISTS idx_modules_active
    ON modules (is_active);

CREATE UNIQUE INDEX IF NOT EXISTS uq_modules_code_upper
    ON modules (UPPER(code));
