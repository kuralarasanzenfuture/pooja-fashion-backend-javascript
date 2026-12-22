-- ============================================================================
-- Migration 094: Employee Attendance Logs (src/modules/employeeManagement/employeeAttendanceLogs)
-- ============================================================================

CREATE TABLE IF NOT EXISTS employee_attendance_logs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,
    employee_id BIGINT NOT NULL,

    attendance_event VARCHAR(20) NOT NULL
        CHECK (attendance_event IN (
            'check_in',
            'check_out',
            'break_start',
            'break_end'
        )),

    event_time TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    attendance_source VARCHAR(20) NOT NULL DEFAULT 'manual'
        CHECK (attendance_source IN (
            'manual',
            'biometric',
            'rfid',
            'mobile',
            'web'
        )),

    device_name VARCHAR(100),
    device_identifier VARCHAR(150),
    external_event_id VARCHAR(150),

    latitude NUMERIC(10,7),
    longitude NUMERIC(10,7),

    remarks TEXT,

    recorded_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, id),

    FOREIGN KEY (company_id, employee_id)
        REFERENCES employees(company_id, id),

    FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    CHECK (
        latitude IS NULL
        OR latitude BETWEEN -90 AND 90
    ),

    CHECK (
        longitude IS NULL
        OR longitude BETWEEN -180 AND 180
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_attendance_external_event
ON employee_attendance_logs(company_id, attendance_source, external_event_id)
WHERE external_event_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_attendance_logs_employee_time
ON employee_attendance_logs(company_id, employee_id, event_time DESC);

CREATE INDEX IF NOT EXISTS idx_attendance_logs_branch_time
ON employee_attendance_logs(company_id, branch_id, event_time DESC);
