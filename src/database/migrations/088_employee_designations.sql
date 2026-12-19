-- ============================================================================
-- Migration 088: Employee Designations (src/modules/employeeManagement/employeeDesignations)
-- ============================================================================

CREATE TABLE IF NOT EXISTS employee_designations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    department_id BIGINT,

    designation_code VARCHAR(30) NOT NULL,
    designation_name VARCHAR(100) NOT NULL,
    description TEXT,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_by BIGINT,
    updated_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, id),
    UNIQUE (company_id, designation_code),
    UNIQUE (company_id, designation_name),

    FOREIGN KEY (company_id)
        REFERENCES companies(id),

    FOREIGN KEY (company_id, department_id)
        REFERENCES departments(company_id, id)
        ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_employee_designations_company_active
    ON employee_designations (company_id, is_active);

CREATE INDEX IF NOT EXISTS idx_employee_designations_department
    ON employee_designations (company_id, department_id);
