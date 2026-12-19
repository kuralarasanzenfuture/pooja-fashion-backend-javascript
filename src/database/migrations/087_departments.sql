-- ============================================================================
-- Migration 087: Departments (src/modules/employeeManagement/departments)
-- ============================================================================

CREATE TABLE IF NOT EXISTS departments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,

    department_code VARCHAR(30) NOT NULL,
    department_name VARCHAR(100) NOT NULL,
    description TEXT,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_by BIGINT,
    updated_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, id),
    UNIQUE (company_id, department_code),
    UNIQUE (company_id, department_name),

    FOREIGN KEY (company_id)
        REFERENCES companies(id)
);

CREATE INDEX IF NOT EXISTS idx_departments_company_active
    ON departments (company_id, is_active);
