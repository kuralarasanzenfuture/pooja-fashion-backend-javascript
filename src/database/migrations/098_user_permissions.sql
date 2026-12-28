-- ============================================================================
-- Migration 098: User Permissions Overrides (src/modules/permissions/userPermissions)
-- ============================================================================

CREATE TABLE IF NOT EXISTS user_permissions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    company_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    action_id BIGINT NOT NULL,

    is_allowed BOOLEAN NOT NULL,

    created_by BIGINT NULL,
    updated_by BIGINT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_user_permissions_company
        FOREIGN KEY (company_id)
        REFERENCES companies (id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT fk_user_permissions_user
        FOREIGN KEY (user_id)
        REFERENCES users (id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    CONSTRAINT fk_user_permissions_action
        FOREIGN KEY (action_id)
        REFERENCES module_actions (id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT uq_user_action
        UNIQUE (company_id, user_id, action_id),

    CONSTRAINT fk_user_permissions_created_by
        FOREIGN KEY (created_by)
        REFERENCES users (id)
        ON DELETE SET NULL,

    CONSTRAINT fk_user_permissions_updated_by
        FOREIGN KEY (updated_by)
        REFERENCES users (id)
        ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_user_permissions_user
    ON user_permissions (company_id, user_id);

CREATE INDEX IF NOT EXISTS idx_user_permissions_action
    ON user_permissions (action_id);
