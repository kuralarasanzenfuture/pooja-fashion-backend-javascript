import { getDatabasePool } from '../connection.js';
import { DEFAULT_DEPARTMENTS } from '../../modules/employeeManagement/departments/department.types.js';
import { DEFAULT_DESIGNATIONS } from '../../modules/employeeManagement/employeeDesignations/employeeDesignation.types.js';
import { DEFAULT_SHIFTS } from '../../modules/employeeManagement/employeeShifts/employeeShift.types.js';
import {
  encryptSensitiveValue,
  extractLast4Digits,
} from '../../modules/employeeManagement/shared/employeeManagement.utils.js';

const SAMPLE_SALARY_HISTORY = [
  {
    slot: 0,
    codes: ['EMP-001', 'EMP-0001'],
    salary_type: 'monthly',
    basic_salary: 18000,
    allowances: 2000,
    deductions: 500,
    gross_salary: 20000,
    net_salary: 19500,
    effective_from: '2026-01-01',
    revision_reason: 'Initial store leadership package',
  },
  {
    slot: 1,
    codes: ['EMP-002', 'EMP-0002'],
    salary_type: 'monthly',
    basic_salary: 12000,
    allowances: 1000,
    deductions: 0,
    gross_salary: 13000,
    net_salary: 13000,
    effective_from: '2026-02-01',
    revision_reason: 'Initial billing & operations package',
  },
  {
    slot: 2,
    codes: ['EMP-003', 'EMP-0003'],
    salary_type: 'monthly',
    basic_salary: 11000,
    allowances: 1000,
    deductions: 0,
    gross_salary: 12000,
    net_salary: 12000,
    effective_from: '2026-03-01',
    revision_reason: 'Initial showroom staff package',
  },
  {
    slot: 3,
    codes: ['EMP-004', 'EMP-0004'],
    salary_type: 'monthly',
    basic_salary: 13000,
    allowances: 1000,
    deductions: 0,
    gross_salary: 14000,
    net_salary: 14000,
    effective_from: '2026-04-01',
    revision_reason: 'Annual increment adjustment',
  },
  {
    slot: 4,
    codes: ['EMP-005', 'EMP-0005'],
    salary_type: 'monthly',
    basic_salary: 16000,
    allowances: 2000,
    deductions: 500,
    gross_salary: 18000,
    net_salary: 17500,
    effective_from: '2026-05-01',
    revision_reason: 'Supervisor promotion package',
  },
];

const SAMPLE_SHIFT_ASSIGNMENTS = [
  { slot: 0, codes: ['EMP-001', 'EMP-0001'], shift_code: 'GENERAL', effective_from: '2026-01-01', assignment_status: 'active' },
  { slot: 1, codes: ['EMP-002', 'EMP-0002'], shift_code: 'MORNING', effective_from: '2026-02-01', assignment_status: 'active' },
  { slot: 2, codes: ['EMP-003', 'EMP-0003'], shift_code: 'EVENING', effective_from: '2026-03-01', assignment_status: 'active' },
  { slot: 3, codes: ['EMP-004', 'EMP-0004'], shift_code: 'MORNING', effective_from: '2026-04-01', assignment_status: 'active' },
  { slot: 4, codes: ['EMP-005', 'EMP-0005'], shift_code: 'GENERAL', effective_from: '2026-05-01', assignment_status: 'active' },
];

const SAMPLE_ATTENDANCE = [
  {
    slot: 0,
    codes: ['EMP-001', 'EMP-0001'],
    attendance_date: '2026-12-17',
    shift_code: 'GENERAL',
    attendance_status: 'present',
    first_check_in: '2026-12-17T09:25:00+05:30',
    last_check_out: '2026-12-17T18:30:00+05:30',
    total_work_minutes: 485,
    overtime_minutes: 0,
    late_minutes: 0,
    early_departure_minutes: 0,
    remarks: 'On time for General shift',
  },
  {
    slot: 1,
    codes: ['EMP-002', 'EMP-0002'],
    attendance_date: '2026-12-17',
    shift_code: 'MORNING',
    attendance_status: 'late',
    first_check_in: '2026-12-17T09:20:00+05:30',
    last_check_out: '2026-12-17T17:00:00+05:30',
    total_work_minutes: 430,
    overtime_minutes: 0,
    late_minutes: 10,
    early_departure_minutes: 0,
    remarks: 'Arrived 20 min after Morning shift start (10 min past grace)',
  },
  {
    slot: 2,
    codes: ['EMP-003', 'EMP-0003'],
    attendance_date: '2026-12-17',
    shift_code: 'EVENING',
    attendance_status: 'present',
    first_check_in: '2026-12-17T12:55:00+05:30',
    last_check_out: '2026-12-17T21:00:00+05:30',
    total_work_minutes: 455,
    overtime_minutes: 0,
    late_minutes: 0,
    early_departure_minutes: 0,
    remarks: 'On time for Evening shift',
  },
  {
    slot: 3,
    codes: ['EMP-004', 'EMP-0004'],
    attendance_date: '2026-12-17',
    shift_code: 'MORNING',
    attendance_status: 'present',
    first_check_in: '2026-12-17T08:55:00+05:30',
    last_check_out: '2026-12-17T17:00:00+05:30',
    total_work_minutes: 485,
    overtime_minutes: 0,
    late_minutes: 0,
    early_departure_minutes: 0,
    remarks: 'Early arrival on Morning shift',
  },
  {
    slot: 4,
    codes: ['EMP-005', 'EMP-0005'],
    attendance_date: '2026-12-17',
    shift_code: 'GENERAL',
    attendance_status: 'absent',
    first_check_in: null,
    last_check_out: null,
    total_work_minutes: 0,
    overtime_minutes: 0,
    late_minutes: 0,
    early_departure_minutes: 0,
    remarks: 'Unplanned absence',
  },
];

const SAMPLE_ATTENDANCE_LOGS = [
  {
    slot: 0,
    codes: ['EMP-001', 'EMP-0001'],
    attendance_event: 'check_in',
    event_time: '2026-12-17T09:25:00+05:30',
    attendance_source: 'manual',
    device_name: 'Admin PC',
    device_identifier: 'ADMIN-PC-01',
    external_event_id: 'SEED-LOG-001',
    remarks: 'Manual check-in from Admin PC',
  },
  {
    slot: 0,
    codes: ['EMP-001', 'EMP-0001'],
    attendance_event: 'check_out',
    event_time: '2026-12-17T18:30:00+05:30',
    attendance_source: 'manual',
    device_name: 'Admin PC',
    device_identifier: 'ADMIN-PC-01',
    external_event_id: 'SEED-LOG-002',
    remarks: 'Manual check-out from Admin PC',
  },
  {
    slot: 1,
    codes: ['EMP-002', 'EMP-0002'],
    attendance_event: 'check_in',
    event_time: '2026-12-17T09:20:00+05:30',
    attendance_source: 'biometric',
    device_name: 'Attendance Device 1',
    device_identifier: 'BIO-MAIN-01',
    external_event_id: 'SEED-LOG-003',
    remarks: 'Biometric gate punch',
  },
  {
    slot: 1,
    codes: ['EMP-002', 'EMP-0002'],
    attendance_event: 'check_out',
    event_time: '2026-12-17T17:00:00+05:30',
    attendance_source: 'biometric',
    device_name: 'Attendance Device 1',
    device_identifier: 'BIO-MAIN-01',
    external_event_id: 'SEED-LOG-004',
    remarks: 'Biometric gate check-out',
  },
  {
    slot: 2,
    codes: ['EMP-003', 'EMP-0003'],
    attendance_event: 'check_in',
    event_time: '2026-12-17T12:55:00+05:30',
    attendance_source: 'rfid',
    device_name: 'Attendance Device 1',
    device_identifier: 'RFID-MAIN-01',
    external_event_id: 'SEED-LOG-005',
    remarks: 'RFID card tap at main entrance',
  },
];

const SAMPLE_EMPLOYEES = [
  {
    employee_code: 'EMP-0003',
    first_name: 'Karthikeyan',
    middle_name: 'R',
    last_name: 'Subramanian',
    email: 'karthik.manager@poojafashion.com',
    mobile: '9876511001',
    alternate_mobile: '9876511091',
    gender: 'male',
    date_of_birth: '1988-05-14',
    blood_group: 'O+',
    current_address_line1: '18 MG Road, Kamaraj Colony',
    current_area: 'Kamaraj Colony',
    current_city: 'Hosur',
    current_district: 'Krishnagiri',
    current_state: 'Tamil Nadu',
    current_postal_code: '635109',
    permanent_address_same_as_current: true,
    joining_date: '2024-01-10',
    confirmation_date: '2024-04-10',
    department_code: 'ADMIN',
    designation_code: 'MANAGER',
    employment_type: 'permanent',
    employment_status: 'active',
    reporting_manager_code: null,
    emergency_contact: {
      contact_name: 'Meenakshi Subramanian',
      relationship: 'spouse',
      mobile: '9876511101',
    },
    bank_account: {
      bank_name: 'State Bank of India',
      branch_name: 'Hosur Main Branch',
      account_holder_name: 'Karthikeyan R Subramanian',
      account_number: '309145882101',
      account_type: 'salary',
      ifsc_code: 'SBIN0000849',
    },
    documents: [
      {
        document_type: 'aadhaar',
        document_number: '412398761001',
        file_name: 'karthik-aadhaar.pdf',
        file_url: '/uploads/employees/seeded/karthik-aadhaar.pdf',
        mime_type: 'application/pdf',
        verification_status: 'verified',
      },
      {
        document_type: 'pan',
        document_number: 'ABCDE1234F',
        file_name: 'karthik-pan.pdf',
        file_url: '/uploads/employees/seeded/karthik-pan.pdf',
        mime_type: 'application/pdf',
        verification_status: 'verified',
      },
    ],
  },
  {
    employee_code: 'EMP-0004',
    first_name: 'Divya',
    middle_name: null,
    last_name: 'Natarajan',
    email: 'divya.cashier@poojafashion.com',
    mobile: '9876511002',
    alternate_mobile: null,
    gender: 'female',
    date_of_birth: '1996-09-22',
    blood_group: 'A+',
    current_address_line1: '42 Anna Nagar East',
    current_area: 'Anna Nagar',
    current_city: 'Hosur',
    current_district: 'Krishnagiri',
    current_state: 'Tamil Nadu',
    current_postal_code: '635109',
    permanent_address_same_as_current: true,
    joining_date: '2024-06-01',
    confirmation_date: '2024-09-01',
    department_code: 'BILLING',
    designation_code: 'CASHIER',
    employment_type: 'permanent',
    employment_status: 'active',
    reporting_manager_code: 'EMP-0003',
    emergency_contact: {
      contact_name: 'Natarajan V',
      relationship: 'father',
      mobile: '9876511102',
    },
    bank_account: {
      bank_name: 'HDFC Bank',
      branch_name: 'Hosur Sipcot',
      account_holder_name: 'Divya Natarajan',
      account_number: '501002398412',
      account_type: 'salary',
      ifsc_code: 'HDFC0001824',
    },
    documents: [
      {
        document_type: 'aadhaar',
        document_number: '412398761002',
        file_name: 'divya-aadhaar.pdf',
        file_url: '/uploads/employees/seeded/divya-aadhaar.pdf',
        mime_type: 'application/pdf',
        verification_status: 'verified',
      },
      {
        document_type: 'appointment_letter',
        document_number: 'PF-APPT-2024-004',
        file_name: 'divya-appointment-letter.pdf',
        file_url: '/uploads/employees/seeded/divya-appointment-letter.pdf',
        mime_type: 'application/pdf',
        verification_status: 'verified',
      },
    ],
  },
  {
    employee_code: 'EMP-0005',
    first_name: 'Praveen',
    middle_name: 'Kumar',
    last_name: 'Selvam',
    email: 'praveen.supervisor@poojafashion.com',
    mobile: '9876511003',
    alternate_mobile: null,
    gender: 'male',
    date_of_birth: '1992-03-11',
    blood_group: 'B+',
    current_address_line1: '77 Bagalur Road',
    current_area: 'Bagalur Road',
    current_city: 'Hosur',
    current_district: 'Krishnagiri',
    current_state: 'Tamil Nadu',
    current_postal_code: '635109',
    permanent_address_same_as_current: false,
    permanent_address_line1: '12 Temple Street',
    permanent_area: 'Gugai',
    permanent_city: 'Salem',
    permanent_district: 'Salem',
    permanent_state: 'Tamil Nadu',
    permanent_postal_code: '636006',
    joining_date: '2024-03-15',
    confirmation_date: '2024-06-15',
    department_code: 'SALES',
    designation_code: 'SUPERVISOR',
    employment_type: 'permanent',
    employment_status: 'active',
    reporting_manager_code: 'EMP-0003',
    emergency_contact: {
      contact_name: 'Selvam K',
      relationship: 'father',
      mobile: '9876511103',
    },
    bank_account: {
      bank_name: 'ICICI Bank',
      branch_name: 'Hosur Town',
      account_holder_name: 'Praveen Kumar Selvam',
      account_number: '024101509833',
      account_type: 'salary',
      ifsc_code: 'ICIC0000241',
    },
    documents: [
      {
        document_type: 'aadhaar',
        document_number: '412398761003',
        file_name: 'praveen-aadhaar.pdf',
        file_url: '/uploads/employees/seeded/praveen-aadhaar.pdf',
        mime_type: 'application/pdf',
        verification_status: 'verified',
      },
    ],
  },
  {
    employee_code: 'EMP-0006',
    first_name: 'Anitha',
    middle_name: null,
    last_name: 'Murugan',
    email: 'anitha.sales@poojafashion.com',
    mobile: '9876511004',
    alternate_mobile: null,
    gender: 'female',
    date_of_birth: '1999-11-05',
    blood_group: 'AB+',
    current_address_line1: '9 Railway Station Road',
    current_area: 'Station Road',
    current_city: 'Krishnagiri',
    current_district: 'Krishnagiri',
    current_state: 'Tamil Nadu',
    current_postal_code: '635001',
    permanent_address_same_as_current: true,
    joining_date: '2025-11-01',
    confirmation_date: null,
    department_code: 'SALES',
    designation_code: 'SALES-EXEC',
    employment_type: 'probation',
    employment_status: 'active',
    reporting_manager_code: 'EMP-0005',
    emergency_contact: {
      contact_name: 'Lakshmi Murugan',
      relationship: 'mother',
      mobile: '9876511104',
    },
    bank_account: {
      bank_name: 'Canara Bank',
      branch_name: 'Krishnagiri Main',
      account_holder_name: 'Anitha Murugan',
      account_number: '112201908744',
      account_type: 'savings',
      ifsc_code: 'CNRB0001122',
    },
    documents: [
      {
        document_type: 'photo',
        document_number: null,
        file_name: 'anitha-photo.jpg',
        file_url: '/uploads/employees/seeded/anitha-photo.jpg',
        mime_type: 'image/jpeg',
        verification_status: 'pending',
      },
      {
        document_type: 'offer_letter',
        document_number: 'PF-OFFER-2025-006',
        file_name: 'anitha-offer-letter.pdf',
        file_url: '/uploads/employees/seeded/anitha-offer-letter.pdf',
        mime_type: 'application/pdf',
        verification_status: 'verified',
      },
    ],
  },
  {
    employee_code: 'EMP-0007',
    first_name: 'Vignesh',
    middle_name: null,
    last_name: 'Balaji',
    email: 'vignesh.store@poojafashion.com',
    mobile: '9876511005',
    alternate_mobile: null,
    gender: 'male',
    date_of_birth: '1994-07-19',
    blood_group: 'O-',
    current_address_line1: '55 Royakottai Main Road',
    current_area: 'Royakottai Road',
    current_city: 'Hosur',
    current_district: 'Krishnagiri',
    current_state: 'Tamil Nadu',
    current_postal_code: '635109',
    permanent_address_same_as_current: true,
    joining_date: '2024-08-12',
    confirmation_date: '2024-11-12',
    department_code: 'INVENTORY',
    designation_code: 'STORE-KEEPER',
    employment_type: 'permanent',
    employment_status: 'active',
    reporting_manager_code: 'EMP-0003',
    emergency_contact: {
      contact_name: 'Balaji S',
      relationship: 'father',
      mobile: '9876511105',
    },
    bank_account: {
      bank_name: 'Indian Bank',
      branch_name: 'Hosur Town',
      account_holder_name: 'Vignesh Balaji',
      account_number: '604512897655',
      account_type: 'salary',
      ifsc_code: 'IDIB000H036',
    },
    documents: [
      {
        document_type: 'experience_certificate',
        document_number: null,
        file_name: 'vignesh-experience.pdf',
        file_url: '/uploads/employees/seeded/vignesh-experience.pdf',
        mime_type: 'application/pdf',
        verification_status: 'verified',
      },
    ],
  },
  {
    employee_code: 'EMP-0008',
    first_name: 'Sangeetha',
    middle_name: null,
    last_name: 'Arumugam',
    email: 'sangeetha.accounts@poojafashion.com',
    mobile: '9876511006',
    alternate_mobile: null,
    gender: 'female',
    date_of_birth: '1991-01-28',
    blood_group: 'B-',
    current_address_line1: '104 Denkanikottai Road',
    current_area: 'Denkanikottai Road',
    current_city: 'Hosur',
    current_district: 'Krishnagiri',
    current_state: 'Tamil Nadu',
    current_postal_code: '635109',
    permanent_address_same_as_current: true,
    joining_date: '2024-02-01',
    confirmation_date: '2024-05-01',
    department_code: 'ACCOUNTS',
    designation_code: 'ACCOUNTANT',
    employment_type: 'permanent',
    employment_status: 'active',
    reporting_manager_code: 'EMP-0003',
    emergency_contact: {
      contact_name: 'Arumugam R',
      relationship: 'spouse',
      mobile: '9876511106',
    },
    bank_account: {
      bank_name: 'Axis Bank',
      branch_name: 'Hosur Branch',
      account_holder_name: 'Sangeetha Arumugam',
      account_number: '918010045676',
      account_type: 'salary',
      ifsc_code: 'UTIB0000432',
    },
    documents: [
      {
        document_type: 'education_certificate',
        document_number: 'BCOM-2013-9821',
        file_name: 'sangeetha-bcom.pdf',
        file_url: '/uploads/employees/seeded/sangeetha-bcom.pdf',
        mime_type: 'application/pdf',
        verification_status: 'verified',
      },
      {
        document_type: 'pan',
        document_number: 'FGHIJ5678K',
        file_name: 'sangeetha-pan.pdf',
        file_url: '/uploads/employees/seeded/sangeetha-pan.pdf',
        mime_type: 'application/pdf',
        verification_status: 'verified',
      },
    ],
  },
];

export const seedEmployeeManagement = async (optionsOrPool = null) => {
  const isOptionsObj =
    optionsOrPool &&
    typeof optionsOrPool === 'object' &&
    typeof optionsOrPool.connect !== 'function';
  const companyId = isOptionsObj ? optionsOrPool.companyId || optionsOrPool.company_id || null : null;
  const injectedPool = isOptionsObj ? optionsOrPool.pool || null : optionsOrPool;

  const pool = injectedPool || getDatabasePool();
  if (!pool) {
    throw new Error('Database pool is not initialized for employeeManagement seeding');
  }

  const client = await pool.connect();

  let totalDepartmentsSeeded = 0;
  let totalDesignationsSeeded = 0;
  let totalEmployeesSeeded = 0;
  let totalBranchAssignmentsSeeded = 0;
  let totalEmergencyContactsSeeded = 0;
  let totalBankAccountsSeeded = 0;
  let totalDocumentsSeeded = 0;
  let totalShiftsSeeded = 0;
  let totalSalaryHistorySeeded = 0;
  let totalShiftAssignmentsSeeded = 0;
  let totalAttendanceSeeded = 0;
  let totalAttendanceLogsSeeded = 0;

  try {
    await client.query('BEGIN');

    const companiesRes = companyId
      ? await client.query('SELECT id, company_name FROM companies WHERE id = $1', [companyId])
      : await client.query('SELECT id, company_name FROM companies ORDER BY id ASC');
    const targetCompanies = companiesRes.rows;

    if (targetCompanies.length === 0) {
      await client.query('COMMIT');
      return {
        totalCompanies: 0,
        totalDepartmentsSeeded,
        totalDesignationsSeeded,
        totalEmployeesSeeded,
        totalBranchAssignmentsSeeded,
        totalEmergencyContactsSeeded,
        totalBankAccountsSeeded,
        totalDocumentsSeeded,
        totalShiftsSeeded,
        totalSalaryHistorySeeded,
        totalShiftAssignmentsSeeded,
      };
    }

    for (const company of targetCompanies) {
      const cId = Number(company.id);

      const userRes = await client.query(
        `SELECT id FROM users WHERE company_id = $1 OR company_id IS NULL ORDER BY id ASC LIMIT 1`,
        [cId]
      );
      const actorId = userRes.rows[0]?.id ? Number(userRes.rows[0].id) : null;

      // 1. Seed Departments (SALES, BILLING, INVENTORY, ACCOUNTS, ADMIN)
      const deptIdByCode = new Map();
      for (const dept of DEFAULT_DEPARTMENTS) {
        const res = await client.query(
          `
            INSERT INTO departments (
              company_id, department_code, department_name, description,
              is_active, created_by, updated_by
            )
            VALUES ($1, $2, $3, $4, $5, $6, $6)
            ON CONFLICT (company_id, department_code)
            DO UPDATE SET
              department_name = EXCLUDED.department_name,
              description = EXCLUDED.description,
              is_active = EXCLUDED.is_active,
              updated_by = COALESCE(departments.updated_by, EXCLUDED.updated_by),
              updated_at = NOW()
            RETURNING id
          `,
          [
            cId,
            dept.department_code,
            dept.department_name,
            dept.description,
            dept.is_active,
            actorId,
          ]
        );
        deptIdByCode.set(dept.department_code, Number(res.rows[0].id));
        totalDepartmentsSeeded++;
      }

      // 2. Seed Designations (MANAGER, CASHIER, SALES-EXEC, STORE-KEEPER, ACCOUNTANT, SUPERVISOR)
      const desigIdByCode = new Map();
      for (const desig of DEFAULT_DESIGNATIONS) {
        const departmentId = deptIdByCode.get(desig.department_code) ?? null;
        const res = await client.query(
          `
            INSERT INTO employee_designations (
              company_id, department_id, designation_code, designation_name,
              description, is_active, created_by, updated_by
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
            ON CONFLICT (company_id, designation_code)
            DO UPDATE SET
              department_id = COALESCE(EXCLUDED.department_id, employee_designations.department_id),
              designation_name = EXCLUDED.designation_name,
              description = EXCLUDED.description,
              is_active = EXCLUDED.is_active,
              updated_by = COALESCE(employee_designations.updated_by, EXCLUDED.updated_by),
              updated_at = NOW()
            RETURNING id
          `,
          [
            cId,
            departmentId,
            desig.designation_code,
            desig.designation_name,
            desig.description,
            desig.is_active,
            actorId,
          ]
        );
        desigIdByCode.set(desig.designation_code, Number(res.rows[0].id));
        totalDesignationsSeeded++;
      }

      // Link seeded admin employees (EMP-0001 / EMP-0002) if present
      if (deptIdByCode.has('ADMIN') && desigIdByCode.has('MANAGER')) {
        await client.query(
          `
            UPDATE employees
            SET department_id = COALESCE(department_id, $1),
                designation_id = COALESCE(designation_id, $2)
            WHERE company_id = $3
              AND employee_code IN ('EMP-0001', 'EMP-0002')
          `,
          [deptIdByCode.get('ADMIN'), desigIdByCode.get('MANAGER'), cId]
        );
      }

      // Resolve company branches for branch assignments
      const branchesRes = await client.query(
        `SELECT id, is_main_branch FROM branches WHERE company_id = $1 ORDER BY is_main_branch DESC, id ASC`,
        [cId]
      );
      const primaryBranchId = branchesRes.rows[0]?.id ? Number(branchesRes.rows[0].id) : null;

      // 3. Seed Employees & Child Records
      const empIdByCode = new Map();
      for (const empDef of SAMPLE_EMPLOYEES) {
        const deptId = deptIdByCode.get(empDef.department_code) ?? null;
        const desigId = desigIdByCode.get(empDef.designation_code) ?? null;
        const reportingManagerId = empDef.reporting_manager_code
          ? empIdByCode.get(empDef.reporting_manager_code) ?? null
          : null;

        const permLine1 = empDef.permanent_address_same_as_current
          ? empDef.current_address_line1
          : empDef.permanent_address_line1 ?? null;
        const permArea = empDef.permanent_address_same_as_current
          ? empDef.current_area
          : empDef.permanent_area ?? null;
        const permCity = empDef.permanent_address_same_as_current
          ? empDef.current_city
          : empDef.permanent_city ?? null;
        const permDistrict = empDef.permanent_address_same_as_current
          ? empDef.current_district
          : empDef.permanent_district ?? null;
        const permState = empDef.permanent_address_same_as_current
          ? empDef.current_state
          : empDef.permanent_state ?? null;
        const permPostal = empDef.permanent_address_same_as_current
          ? empDef.current_postal_code
          : empDef.permanent_postal_code ?? null;

        const empRes = await client.query(
          `
            INSERT INTO employees (
              company_id, employee_code, first_name, middle_name, last_name,
              email, mobile, alternate_mobile, gender, date_of_birth, blood_group,
              current_address_line1, current_area, current_city, current_district,
              current_state, current_country, current_postal_code,
              permanent_address_line1, permanent_area, permanent_city, permanent_district,
              permanent_state, permanent_country, permanent_postal_code,
              permanent_address_same_as_current,
              joining_date, confirmation_date, department_id, designation_id,
              employment_type, employment_status,
              reporting_manager_id, created_by, updated_by
            )
            VALUES (
              $1, $2, $3, $4, $5,
              $6, $7, $8, $9, $10, $11,
              $12, $13, $14, $15,
              $16, 'India', $17,
              $18, $19, $20, $21,
              $22, 'India', $23,
              $24,
              $25, $26, $27, $28,
              $29, $30,
              $31, $32, $32
            )
            ON CONFLICT (company_id, employee_code)
            DO UPDATE SET
              department_id = COALESCE(employees.department_id, EXCLUDED.department_id),
              designation_id = COALESCE(employees.designation_id, EXCLUDED.designation_id),
              reporting_manager_id = COALESCE(employees.reporting_manager_id, EXCLUDED.reporting_manager_id),
              updated_at = NOW()
            RETURNING id
          `,
          [
            cId,
            empDef.employee_code,
            empDef.first_name,
            empDef.middle_name,
            empDef.last_name,
            empDef.email,
            empDef.mobile,
            empDef.alternate_mobile,
            empDef.gender,
            empDef.date_of_birth,
            empDef.blood_group,
            empDef.current_address_line1,
            empDef.current_area,
            empDef.current_city,
            empDef.current_district,
            empDef.current_state,
            empDef.current_postal_code,
            permLine1,
            permArea,
            permCity,
            permDistrict,
            permState,
            permPostal,
            Boolean(empDef.permanent_address_same_as_current),
            empDef.joining_date,
            empDef.confirmation_date,
            deptId,
            desigId,
            empDef.employment_type,
            empDef.employment_status,
            reportingManagerId,
            actorId,
          ]
        );
        const empId = Number(empRes.rows[0].id);
        empIdByCode.set(empDef.employee_code, empId);
        totalEmployeesSeeded++;

        // 3a. Primary Branch Assignment (if company has a branch)
        if (primaryBranchId) {
          const existingBranchRes = await client.query(
            `SELECT id FROM employee_branch_assignments WHERE company_id = $1 AND employee_id = $2 LIMIT 1`,
            [cId, empId]
          );
          if (existingBranchRes.rowCount === 0) {
            await client.query(
              `
                INSERT INTO employee_branch_assignments (
                  company_id, employee_id, branch_id, is_primary,
                  effective_from, assignment_status, created_by
                )
                VALUES ($1, $2, $3, TRUE, $4, 'active', $5)
              `,
              [cId, empId, primaryBranchId, empDef.joining_date, actorId]
            );
            totalBranchAssignmentsSeeded++;
          }
        }

        // 3b. Primary Emergency Contact
        if (empDef.emergency_contact) {
          const existingContactRes = await client.query(
            `SELECT id FROM employee_emergency_contacts WHERE company_id = $1 AND employee_id = $2 LIMIT 1`,
            [cId, empId]
          );
          if (existingContactRes.rowCount === 0) {
            await client.query(
              `
                INSERT INTO employee_emergency_contacts (
                  company_id, employee_id, contact_name, relationship, mobile, is_primary
                )
                VALUES ($1, $2, $3, $4, $5, TRUE)
              `,
              [
                cId,
                empId,
                empDef.emergency_contact.contact_name,
                empDef.emergency_contact.relationship,
                empDef.emergency_contact.mobile,
              ]
            );
            totalEmergencyContactsSeeded++;
          }
        }

        // 3c. Primary Salary/Bank Account
        if (empDef.bank_account) {
          const existingBankRes = await client.query(
            `SELECT id FROM employee_bank_accounts WHERE company_id = $1 AND employee_id = $2 LIMIT 1`,
            [cId, empId]
          );
          if (existingBankRes.rowCount === 0) {
            await client.query(
              `
                INSERT INTO employee_bank_accounts (
                  company_id, employee_id, bank_name, branch_name, account_holder_name,
                  account_number_encrypted, account_number_last4, account_type,
                  ifsc_code, is_primary, is_active
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, TRUE, TRUE)
              `,
              [
                cId,
                empId,
                empDef.bank_account.bank_name,
                empDef.bank_account.branch_name,
                empDef.bank_account.account_holder_name,
                encryptSensitiveValue(empDef.bank_account.account_number),
                extractLast4Digits(empDef.bank_account.account_number),
                empDef.bank_account.account_type,
                empDef.bank_account.ifsc_code,
              ]
            );
            totalBankAccountsSeeded++;
          }
        }

        // 3d. Employee Documents
        if (Array.isArray(empDef.documents)) {
          for (const docDef of empDef.documents) {
            const existingDocRes = await client.query(
              `
                SELECT id FROM employee_documents
                WHERE company_id = $1 AND employee_id = $2 AND document_type = $3 AND file_name = $4
                LIMIT 1
              `,
              [cId, empId, docDef.document_type, docDef.file_name]
            );
            if (existingDocRes.rowCount === 0) {
              const isVerified = docDef.verification_status === 'verified';
              await client.query(
                `
                  INSERT INTO employee_documents (
                    company_id, employee_id, document_type, document_number_encrypted,
                    file_name, file_url, file_key, mime_type,
                    verification_status, verified_by, verified_at, uploaded_by
                  )
                  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
                `,
                [
                  cId,
                  empId,
                  docDef.document_type,
                  docDef.document_number ? encryptSensitiveValue(docDef.document_number) : null,
                  docDef.file_name,
                  docDef.file_url,
                  docDef.file_url ? docDef.file_url.replace(/^\//, '') : null,
                  docDef.mime_type,
                  docDef.verification_status,
                  isVerified ? actorId : null,
                  isVerified ? new Date() : null,
                  actorId,
                ]
              );
              totalDocumentsSeeded++;
            }
          }
        }
      }

      // 4. Seed Shifts (MORNING, EVENING, GENERAL)
      const shiftIdByCode = new Map();
      for (const shiftDef of DEFAULT_SHIFTS) {
        const shiftRes = await client.query(
          `
            INSERT INTO employee_shifts (
              company_id, shift_code, shift_name, start_time, end_time,
              break_minutes, grace_minutes, description, is_active, created_by, updated_by
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10)
            ON CONFLICT (company_id, shift_code)
            DO UPDATE SET
              shift_name = EXCLUDED.shift_name,
              start_time = EXCLUDED.start_time,
              end_time = EXCLUDED.end_time,
              break_minutes = EXCLUDED.break_minutes,
              grace_minutes = EXCLUDED.grace_minutes,
              description = EXCLUDED.description,
              is_active = EXCLUDED.is_active,
              updated_at = NOW()
            RETURNING id
          `,
          [
            cId,
            shiftDef.shift_code,
            shiftDef.shift_name,
            shiftDef.start_time,
            shiftDef.end_time,
            shiftDef.break_minutes,
            shiftDef.grace_minutes,
            shiftDef.description,
            shiftDef.is_active,
            actorId,
          ]
        );
        shiftIdByCode.set(shiftDef.shift_code, Number(shiftRes.rows[0].id));
        totalShiftsSeeded++;
      }

      // Resolve company employees by code (supporting both EMP-001 / EMP-0001) + ordered fallback
      const existingEmpsRes = await client.query(
        `SELECT id, employee_code FROM employees WHERE company_id = $1 ORDER BY id ASC`,
        [cId]
      );
      const orderedEmpIds = [];
      for (const row of existingEmpsRes.rows) {
        const codeUpper = String(row.employee_code || '').toUpperCase();
        const numericId = Number(row.id);
        if (codeUpper && !empIdByCode.has(codeUpper)) {
          empIdByCode.set(codeUpper, numericId);
        }
        if (!orderedEmpIds.includes(numericId)) orderedEmpIds.push(numericId);
      }
      for (const seededId of empIdByCode.values()) {
        if (!orderedEmpIds.includes(seededId)) orderedEmpIds.push(seededId);
      }

      const resolveSampleEmployeeId = (slot, codes) => {
        for (const c of codes) {
          const found = empIdByCode.get(c.toUpperCase());
          if (found) return found;
        }
        return orderedEmpIds[slot] ?? null;
      };

      // 5. Seed Employee Salary History
      for (const salDef of SAMPLE_SALARY_HISTORY) {
        const empId = resolveSampleEmployeeId(salDef.slot, salDef.codes);
        if (!empId) continue;

        const existingSalRes = await client.query(
          `
            SELECT id FROM employee_salary_history
            WHERE company_id = $1 AND employee_id = $2 AND effective_from = $3
            LIMIT 1
          `,
          [cId, empId, salDef.effective_from]
        );
        if (existingSalRes.rowCount === 0) {
          await client.query(
            `
              INSERT INTO employee_salary_history (
                company_id, employee_id, salary_type,
                basic_salary, allowances, deductions, gross_salary, net_salary,
                effective_from, effective_to, revision_reason, created_by
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NULL, $10, $11)
            `,
            [
              cId,
              empId,
              salDef.salary_type,
              salDef.basic_salary,
              salDef.allowances,
              salDef.deductions,
              salDef.gross_salary,
              salDef.net_salary,
              salDef.effective_from,
              salDef.revision_reason,
              actorId,
            ]
          );
          totalSalaryHistorySeeded++;
        }
      }

      // 6. Seed Employee Shift Assignments
      if (primaryBranchId) {
        for (const assignDef of SAMPLE_SHIFT_ASSIGNMENTS) {
          const empId = resolveSampleEmployeeId(assignDef.slot, assignDef.codes);
          const shiftId = shiftIdByCode.get(assignDef.shift_code);
          if (!empId || !shiftId) continue;

          const existingShiftAssignRes = await client.query(
            `
              SELECT id FROM employee_shift_assignments
              WHERE company_id = $1 AND employee_id = $2 AND branch_id = $3 AND shift_id = $4 AND effective_from = $5
              LIMIT 1
            `,
            [cId, empId, primaryBranchId, shiftId, assignDef.effective_from]
          );
          if (existingShiftAssignRes.rowCount === 0) {
            await client.query(
              `
                INSERT INTO employee_shift_assignments (
                  company_id, employee_id, branch_id, shift_id,
                  effective_from, effective_to, assignment_status, assigned_by
                )
                VALUES ($1, $2, $3, $4, $5, NULL, $6, $7)
              `,
              [
                cId,
                empId,
                primaryBranchId,
                shiftId,
                assignDef.effective_from,
                assignDef.assignment_status,
                actorId,
              ]
            );
            totalShiftAssignmentsSeeded++;
          }
        }
      }

      // 7. Seed Employee Daily Attendance
      if (primaryBranchId) {
        for (const attDef of SAMPLE_ATTENDANCE) {
          const empId = resolveSampleEmployeeId(attDef.slot, attDef.codes);
          const shiftId = shiftIdByCode.get(attDef.shift_code) ?? null;
          if (!empId) continue;

          const existingAttRes = await client.query(
            `
              SELECT id FROM employee_attendance
              WHERE company_id = $1 AND employee_id = $2 AND attendance_date = $3::date
              LIMIT 1
            `,
            [cId, empId, attDef.attendance_date]
          );
          if (existingAttRes.rowCount === 0) {
            await client.query(
              `
                INSERT INTO employee_attendance (
                  company_id, branch_id, employee_id, attendance_date, shift_id,
                  attendance_status, first_check_in, last_check_out,
                  total_work_minutes, overtime_minutes, late_minutes, early_departure_minutes,
                  remarks, marked_by
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
              `,
              [
                cId,
                primaryBranchId,
                empId,
                attDef.attendance_date,
                shiftId,
                attDef.attendance_status,
                attDef.first_check_in,
                attDef.last_check_out,
                attDef.total_work_minutes,
                attDef.overtime_minutes,
                attDef.late_minutes,
                attDef.early_departure_minutes,
                attDef.remarks,
                actorId,
              ]
            );
            totalAttendanceSeeded++;
          }
        }

        // 8. Seed Employee Attendance Logs
        for (const logDef of SAMPLE_ATTENDANCE_LOGS) {
          const empId = resolveSampleEmployeeId(logDef.slot, logDef.codes);
          if (!empId) continue;

          const existingLogRes = await client.query(
            `
              SELECT id FROM employee_attendance_logs
              WHERE company_id = $1
                AND attendance_source = $2
                AND external_event_id = $3
              LIMIT 1
            `,
            [cId, logDef.attendance_source, logDef.external_event_id]
          );
          if (existingLogRes.rowCount === 0) {
            await client.query(
              `
                INSERT INTO employee_attendance_logs (
                  company_id, branch_id, employee_id,
                  attendance_event, event_time, attendance_source,
                  device_name, device_identifier, external_event_id,
                  remarks, recorded_by
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
              `,
              [
                cId,
                primaryBranchId,
                empId,
                logDef.attendance_event,
                logDef.event_time,
                logDef.attendance_source,
                logDef.device_name,
                logDef.device_identifier,
                logDef.external_event_id,
                logDef.remarks,
                actorId,
              ]
            );
            totalAttendanceLogsSeeded++;
          }
        }
      }
    }

    await client.query('COMMIT');
    console.log(
      `\n🎉 [SEEDER:EMPLOYEE_MANAGEMENT] Completed (${totalDepartmentsSeeded} departments, ${totalDesignationsSeeded} designations, ${totalEmployeesSeeded} employees, ${totalBranchAssignmentsSeeded} branch assignments, ${totalEmergencyContactsSeeded} emergency contacts, ${totalBankAccountsSeeded} bank accounts, ${totalDocumentsSeeded} documents, ${totalShiftsSeeded} shifts, ${totalSalaryHistorySeeded} salary history rows, ${totalShiftAssignmentsSeeded} shift assignments, ${totalAttendanceSeeded} attendance rows, ${totalAttendanceLogsSeeded} attendance logs across ${targetCompanies.length} company/companies)`
    );

    return {
      totalCompanies: targetCompanies.length,
      totalDepartmentsSeeded,
      totalDesignationsSeeded,
      totalEmployeesSeeded,
      totalBranchAssignmentsSeeded,
      totalEmergencyContactsSeeded,
      totalBankAccountsSeeded,
      totalDocumentsSeeded,
      totalShiftsSeeded,
      totalSalaryHistorySeeded,
      totalShiftAssignmentsSeeded,
      totalAttendanceSeeded,
      totalAttendanceLogsSeeded,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('❌ Error seeding employee management:', err.message);
    throw err;
  } finally {
    client.release();
  }
};
