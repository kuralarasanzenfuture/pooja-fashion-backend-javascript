-- ============================================================================
-- Migration 092: Employee Shift Assignments (src/modules/employeeManagement/employeeShiftAssignments)
-- ============================================================================

CREATE TABLE IF NOT EXISTS employee_shift_assignments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    employee_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,
    shift_id BIGINT NOT NULL,

    effective_from DATE NOT NULL,
    effective_to DATE,

    assignment_status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (assignment_status IN ('active', 'inactive')),

    assigned_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, id),

    FOREIGN KEY (company_id, employee_id)
        REFERENCES employees(company_id, id),

    FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    FOREIGN KEY (company_id, shift_id)
        REFERENCES employee_shifts(company_id, id),

    CHECK (
        effective_to IS NULL
        OR effective_to >= effective_from
    )
);

CREATE INDEX IF NOT EXISTS idx_employee_shift_assignments
ON employee_shift_assignments(company_id, employee_id, effective_from);

CREATE INDEX IF NOT EXISTS idx_employee_shift_assignments_branch_shift
ON employee_shift_assignments(company_id, branch_id, shift_id, assignment_status);
