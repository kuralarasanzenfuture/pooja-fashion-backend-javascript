-- ============================================================================
-- Migration 093: Employee Attendance (src/modules/employeeManagement/employeeAttendance)
-- ============================================================================

CREATE TABLE IF NOT EXISTS employee_attendance (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,
    employee_id BIGINT NOT NULL,

    attendance_date DATE NOT NULL,
    shift_id BIGINT,

    attendance_status VARCHAR(20) NOT NULL
        CHECK (attendance_status IN (
            'present',
            'absent',
            'late',
            'half_day',
            'leave',
            'holiday',
            'week_off'
        )),

    first_check_in TIMESTAMPTZ,
    last_check_out TIMESTAMPTZ,

    total_work_minutes INTEGER NOT NULL DEFAULT 0,
    overtime_minutes INTEGER NOT NULL DEFAULT 0,
    late_minutes INTEGER NOT NULL DEFAULT 0,
    early_departure_minutes INTEGER NOT NULL DEFAULT 0,

    remarks VARCHAR(500),

    marked_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, id),
    UNIQUE (company_id, employee_id, attendance_date),

    FOREIGN KEY (company_id, employee_id)
        REFERENCES employees(company_id, id),

    FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    FOREIGN KEY (company_id, shift_id)
        REFERENCES employee_shifts(company_id, id),

    CHECK (total_work_minutes >= 0),
    CHECK (overtime_minutes >= 0),
    CHECK (late_minutes >= 0),
    CHECK (early_departure_minutes >= 0),

    CHECK (
        last_check_out IS NULL
        OR first_check_in IS NULL
        OR last_check_out >= first_check_in
    )
);

CREATE INDEX IF NOT EXISTS idx_employee_attendance_date
ON employee_attendance(company_id, branch_id, attendance_date);

CREATE INDEX IF NOT EXISTS idx_employee_attendance_employee_date
ON employee_attendance(company_id, employee_id, attendance_date DESC);

CREATE INDEX IF NOT EXISTS idx_employee_attendance_status_date
ON employee_attendance(company_id, attendance_date, attendance_status);
