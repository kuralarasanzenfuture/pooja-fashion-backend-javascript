-- ============================================================================
-- Migration 089: Employee Master & Child Tables
--   1. employees (personal, employment & current/permanent address details)
--   2. employee_branch_assignments (branch history & primary branch)
--   3. employee_emergency_contacts (emergency contact details)
--   4. employee_bank_accounts (salary/bank account details)
--   5. employee_documents (Aadhaar, PAN, certificates, photos & files)
-- ============================================================================

-- Ensure composite unique key exists on branches(company_id, id) for composite FKs
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        WHERE t.relname = 'branches'
          AND c.contype IN ('u', 'p')
          AND c.conname = 'uq_branches_company_id'
    ) THEN
        ALTER TABLE branches
            ADD CONSTRAINT uq_branches_company_id UNIQUE (company_id, id);
    END IF;
END $$;

-- ============================================================================
-- 1. employees
-- ============================================================================
CREATE TABLE IF NOT EXISTS employees (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,

    user_id BIGINT UNIQUE,
    employee_code VARCHAR(50) NOT NULL,

    -- Personal information
    first_name VARCHAR(100) NOT NULL,
    middle_name VARCHAR(100),
    last_name VARCHAR(100),

    email VARCHAR(150),
    mobile VARCHAR(20) NOT NULL,
    alternate_mobile VARCHAR(20),

    gender VARCHAR(20)
        CHECK (gender IN (
            'male', 'female', 'other', 'prefer_not_to_say'
        )),

    date_of_birth DATE,
    blood_group VARCHAR(5),

    -- Current address
    current_address_line1 VARCHAR(255),
    current_address_line2 VARCHAR(255),
    current_area VARCHAR(100),
    current_city VARCHAR(100),
    current_district VARCHAR(100),
    current_state VARCHAR(100),
    current_country VARCHAR(100) DEFAULT 'India',
    current_postal_code VARCHAR(20),

    -- Permanent address
    permanent_address_line1 VARCHAR(255),
    permanent_address_line2 VARCHAR(255),
    permanent_area VARCHAR(100),
    permanent_city VARCHAR(100),
    permanent_district VARCHAR(100),
    permanent_state VARCHAR(100),
    permanent_country VARCHAR(100) DEFAULT 'India',
    permanent_postal_code VARCHAR(20),

    permanent_address_same_as_current BOOLEAN
        NOT NULL DEFAULT FALSE,

    -- Employment information
    joining_date DATE NOT NULL,
    confirmation_date DATE,
    leaving_date DATE,

    department_id BIGINT,
    designation_id BIGINT,

    employment_type VARCHAR(30) NOT NULL DEFAULT 'permanent'
        CHECK (employment_type IN (
            'permanent',
            'probation',
            'contract',
            'temporary',
            'part_time',
            'intern'
        )),

    employment_status VARCHAR(30) NOT NULL DEFAULT 'active'
        CHECK (employment_status IN (
            'active',
            'inactive',
            'resigned',
            'terminated',
            'retired'
        )),

    reporting_manager_id BIGINT,

    -- Profile image
    profile_image_url VARCHAR(500),
    profile_image_key VARCHAR(500),

    notes TEXT,

    -- Audit fields
    created_by BIGINT,
    updated_by BIGINT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, id),
    UNIQUE (company_id, employee_code),

    FOREIGN KEY (company_id)
        REFERENCES companies(id),

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE SET NULL,

    FOREIGN KEY (company_id, department_id)
        REFERENCES departments(company_id, id),

    FOREIGN KEY (company_id, designation_id)
        REFERENCES employee_designations(company_id, id),

    FOREIGN KEY (company_id, reporting_manager_id)
        REFERENCES employees(company_id, id),

    CHECK (
        leaving_date IS NULL
        OR leaving_date >= joining_date
    )
);

-- Link users.employee_id -> employees.id now that employees table exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint c
        JOIN pg_class t ON c.conrelid = t.oid
        WHERE t.relname = 'users'
          AND c.conname = 'fk_users_employee'
    ) THEN
        ALTER TABLE users
            ADD CONSTRAINT fk_users_employee
            FOREIGN KEY (employee_id)
            REFERENCES employees(id)
            ON DELETE SET NULL;
    END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_employees_company_email
ON employees(company_id, LOWER(email))
WHERE email IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_employees_company_mobile
ON employees(company_id, mobile);

CREATE INDEX IF NOT EXISTS idx_employees_company_department
ON employees(company_id, department_id);

CREATE INDEX IF NOT EXISTS idx_employees_company_designation
ON employees(company_id, designation_id);

CREATE INDEX IF NOT EXISTS idx_employees_reporting_manager
ON employees(company_id, reporting_manager_id);

-- ============================================================================
-- 2. employee_branch_assignments
-- ============================================================================
CREATE TABLE IF NOT EXISTS employee_branch_assignments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    employee_id BIGINT NOT NULL,
    branch_id BIGINT NOT NULL,

    is_primary BOOLEAN NOT NULL DEFAULT FALSE,

    effective_from DATE NOT NULL,
    effective_to DATE,

    assignment_status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (assignment_status IN ('active', 'inactive')),

    created_by BIGINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (company_id, id),

    FOREIGN KEY (company_id, employee_id)
        REFERENCES employees(company_id, id),

    FOREIGN KEY (company_id, branch_id)
        REFERENCES branches(company_id, id),

    CHECK (
        effective_to IS NULL
        OR effective_to >= effective_from
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_employee_primary_branch
ON employee_branch_assignments(company_id, employee_id)
WHERE is_primary = TRUE
  AND assignment_status = 'active';

CREATE INDEX IF NOT EXISTS idx_employee_branch_assignments_employee
ON employee_branch_assignments(company_id, employee_id);

CREATE INDEX IF NOT EXISTS idx_employee_branch_assignments_branch
ON employee_branch_assignments(company_id, branch_id);

-- ============================================================================
-- 3. employee_emergency_contacts
-- ============================================================================
CREATE TABLE IF NOT EXISTS employee_emergency_contacts (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    employee_id BIGINT NOT NULL,

    contact_name VARCHAR(150) NOT NULL,
    relationship VARCHAR(30) NOT NULL
        CHECK (relationship IN (
            'father',
            'mother',
            'spouse',
            'son',
            'daughter',
            'brother',
            'sister',
            'friend',
            'relative',
            'other'
        )),

    mobile VARCHAR(20) NOT NULL,
    alternate_mobile VARCHAR(20),

    is_primary BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    FOREIGN KEY (company_id, employee_id)
        REFERENCES employees(company_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_employee_primary_emergency
ON employee_emergency_contacts(company_id, employee_id)
WHERE is_primary = TRUE;

CREATE INDEX IF NOT EXISTS idx_employee_emergency_contacts_employee
ON employee_emergency_contacts(company_id, employee_id);

-- ============================================================================
-- 4. employee_bank_accounts
-- ============================================================================
CREATE TABLE IF NOT EXISTS employee_bank_accounts (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    employee_id BIGINT NOT NULL,

    bank_name VARCHAR(150) NOT NULL,
    branch_name VARCHAR(150),

    account_holder_name VARCHAR(150) NOT NULL,

    account_number_encrypted TEXT NOT NULL,
    account_number_last4 VARCHAR(4),

    account_type VARCHAR(30)
        CHECK (account_type IN (
            'savings',
            'current',
            'salary',
            'other'
        )),

    ifsc_code VARCHAR(15),

    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    FOREIGN KEY (company_id, employee_id)
        REFERENCES employees(company_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_employee_primary_bank
ON employee_bank_accounts(company_id, employee_id)
WHERE is_primary = TRUE
  AND is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_employee_bank_accounts_employee
ON employee_bank_accounts(company_id, employee_id);

-- ============================================================================
-- 5. employee_documents
-- ============================================================================
CREATE TABLE IF NOT EXISTS employee_documents (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id BIGINT NOT NULL,
    employee_id BIGINT NOT NULL,

    document_type VARCHAR(50) NOT NULL,

    document_number_encrypted TEXT,

    file_name VARCHAR(255) NOT NULL,
    file_url VARCHAR(500),
    file_key VARCHAR(500),

    mime_type VARCHAR(100),
    file_size_bytes BIGINT,

    issue_date DATE,
    expiry_date DATE,

    verification_status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (verification_status IN (
            'pending',
            'verified',
            'rejected'
        )),

    verified_by BIGINT,
    verified_at TIMESTAMPTZ,
    remarks TEXT,

    uploaded_by BIGINT,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    FOREIGN KEY (company_id, employee_id)
        REFERENCES employees(company_id, id),

    CHECK (
        file_size_bytes IS NULL
        OR file_size_bytes >= 0
    ),

    CHECK (
        expiry_date IS NULL
        OR issue_date IS NULL
        OR expiry_date >= issue_date
    )
);

CREATE INDEX IF NOT EXISTS idx_employee_documents_employee
ON employee_documents(company_id, employee_id);

CREATE INDEX IF NOT EXISTS idx_employee_documents_type
ON employee_documents(company_id, document_type);

CREATE INDEX IF NOT EXISTS idx_employee_documents_verification
ON employee_documents(company_id, verification_status);
