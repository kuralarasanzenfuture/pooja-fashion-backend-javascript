-- ============================================================================
-- Migration 091: Employee Shifts Master (src/modules/employeeManagement/employeeShifts)
-- Must execute before 092_employee_shift_assignments.sql
-- ============================================================================

CREATE TABLE IF NOT EXISTS employee_shifts (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,

    shift_code VARCHAR(30) NOT NULL,
    shift_name VARCHAR(100) NOT NULL,

    start_time TIME NOT NULL,
    end_time TIME NOT NULL,

    break_minutes INTEGER NOT NULL DEFAULT 0,
    grace_minutes INTEGER NOT NULL DEFAULT 0,

    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_by BIGINT,
    updated_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, id),
    UNIQUE (company_id, shift_code),
    UNIQUE (company_id, shift_name),

    FOREIGN KEY (company_id)
        REFERENCES companies(id),

    CHECK (break_minutes >= 0),
    CHECK (grace_minutes >= 0)
);

CREATE INDEX IF NOT EXISTS idx_employee_shifts_company_active
ON employee_shifts(company_id, is_active);
