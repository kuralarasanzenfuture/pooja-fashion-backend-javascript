-- ============================================================================
-- Migration 090: Employee Salary History (src/modules/employeeManagement/employeeSalaryHistory)
-- ============================================================================

CREATE TABLE IF NOT EXISTS employee_salary_history (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    employee_id BIGINT NOT NULL,

    salary_type VARCHAR(20) NOT NULL DEFAULT 'monthly'
        CHECK (salary_type IN (
            'monthly',
            'daily',
            'hourly',
            'annual'
        )),

    basic_salary NUMERIC(18,2) NOT NULL DEFAULT 0,
    allowances NUMERIC(18,2) NOT NULL DEFAULT 0,
    deductions NUMERIC(18,2) NOT NULL DEFAULT 0,

    gross_salary NUMERIC(18,2) NOT NULL DEFAULT 0,
    net_salary NUMERIC(18,2) NOT NULL DEFAULT 0,

    effective_from DATE NOT NULL,
    effective_to DATE,

    revision_reason TEXT,

    created_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, id),

    FOREIGN KEY (company_id, employee_id)
        REFERENCES employees(company_id, id),

    CHECK (effective_to IS NULL OR effective_to >= effective_from),
    CHECK (basic_salary >= 0),
    CHECK (allowances >= 0),
    CHECK (deductions >= 0),
    CHECK (gross_salary >= 0),
    CHECK (net_salary >= 0)
);

CREATE INDEX IF NOT EXISTS idx_employee_salary_history
ON employee_salary_history(company_id, employee_id, effective_from DESC);
