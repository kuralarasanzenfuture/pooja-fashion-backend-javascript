-- ============================================================================
-- Migration 097: Role Permissions (src/modules/permissions/rolePermissions)
-- ============================================================================

CREATE TABLE IF NOT EXISTS role_permissions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    role_id BIGINT NOT NULL,
    action_id BIGINT NOT NULL,

    is_allowed BOOLEAN NOT NULL DEFAULT TRUE,

    created_by BIGINT NULL,
    updated_by BIGINT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_role_permissions_role
        FOREIGN KEY (role_id)
        REFERENCES roles (id)
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    CONSTRAINT fk_role_permissions_action
        FOREIGN KEY (action_id)
        REFERENCES module_actions (id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    CONSTRAINT uq_role_action
        UNIQUE (role_id, action_id),

    CONSTRAINT fk_role_permissions_created_by
        FOREIGN KEY (created_by)
        REFERENCES users (id)
        ON DELETE SET NULL,

    CONSTRAINT fk_role_permissions_updated_by
        FOREIGN KEY (updated_by)
        REFERENCES users (id)
        ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_role_permissions_role
    ON role_permissions (role_id);

CREATE INDEX IF NOT EXISTS idx_role_permissions_action
    ON role_permissions (action_id);
