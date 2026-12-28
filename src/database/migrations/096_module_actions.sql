-- ============================================================================
-- Migration 096: Module Actions (src/modules/permissions/moduleActions)
-- ============================================================================

CREATE TABLE IF NOT EXISTS module_actions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    module_id BIGINT NOT NULL,

    action_code VARCHAR(50) NOT NULL,
    action_name VARCHAR(100) NOT NULL,
    description VARCHAR(255),

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_module_actions_module
        FOREIGN KEY (module_id)
        REFERENCES modules (id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT uq_module_action
        UNIQUE (module_id, action_code),

    CONSTRAINT chk_module_actions_code_not_blank
        CHECK (BTRIM (action_code) <> ''),

    CONSTRAINT chk_module_actions_name_not_blank
        CHECK (BTRIM (action_name) <> '')
);

CREATE INDEX IF NOT EXISTS idx_module_actions_module
    ON module_actions (module_id);

CREATE INDEX IF NOT EXISTS idx_module_actions_active
    ON module_actions (is_active);
