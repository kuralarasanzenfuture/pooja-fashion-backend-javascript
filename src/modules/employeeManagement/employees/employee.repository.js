import { getDatabasePool } from '../../../database/connection.js';
import { EMPLOYEE_SORT_FIELDS } from './employee.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BASE = `
  SELECT
    e.*,
    c.company_name,
    u.username,
    d.department_code,
    d.department_name,
    ed.designation_code,
    ed.designation_name,
    rm.employee_code AS reporting_manager_code,
    NULLIF(
      BTRIM(CONCAT_WS(' ', rm.first_name, rm.middle_name, rm.last_name)),
      ''
    ) AS reporting_manager_name,
    pba.branch_id AS primary_branch_id,
    pb.branch_code AS primary_branch_code,
    pb.branch_name AS primary_branch_name
  FROM employees e
  JOIN companies c ON c.id = e.company_id
  LEFT JOIN users u ON u.id = e.user_id
  LEFT JOIN departments d ON d.company_id = e.company_id AND d.id = e.department_id
  LEFT JOIN employee_designations ed ON ed.company_id = e.company_id AND ed.id = e.designation_id
  LEFT JOIN employees rm ON rm.company_id = e.company_id AND rm.id = e.reporting_manager_id
  LEFT JOIN employee_branch_assignments pba
    ON pba.company_id = e.company_id
   AND pba.employee_id = e.id
   AND pba.is_primary = TRUE
   AND pba.assignment_status = 'active'
  LEFT JOIN branches pb ON pb.company_id = pba.company_id AND pb.id = pba.branch_id
`;

const VALID_SORT_COLUMNS = {
  [EMPLOYEE_SORT_FIELDS.ID]: 'e.id',
  [EMPLOYEE_SORT_FIELDS.EMPLOYEE_CODE]: 'e.employee_code',
  [EMPLOYEE_SORT_FIELDS.FIRST_NAME]: 'e.first_name',
  [EMPLOYEE_SORT_FIELDS.EMAIL]: 'e.email',
  [EMPLOYEE_SORT_FIELDS.MOBILE]: 'e.mobile',
  [EMPLOYEE_SORT_FIELDS.JOINING_DATE]: 'e.joining_date',
  [EMPLOYEE_SORT_FIELDS.EMPLOYMENT_TYPE]: 'e.employment_type',
  [EMPLOYEE_SORT_FIELDS.EMPLOYMENT_STATUS]: 'e.employment_status',
  [EMPLOYEE_SORT_FIELDS.CREATED_AT]: 'e.created_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`e.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.department_id) {
    conditions.push(`e.department_id = $${idx++}`);
    values.push(filters.department_id);
  }
  if (filters.designation_id) {
    conditions.push(`e.designation_id = $${idx++}`);
    values.push(filters.designation_id);
  }
  if (filters.reporting_manager_id) {
    conditions.push(`e.reporting_manager_id = $${idx++}`);
    values.push(filters.reporting_manager_id);
  }
  if (filters.employment_type) {
    conditions.push(`e.employment_type = $${idx++}`);
    values.push(filters.employment_type);
  }
  if (filters.employment_status) {
    conditions.push(`e.employment_status = $${idx++}`);
    values.push(filters.employment_status);
  }
  if (filters.branch_id) {
    conditions.push(`EXISTS (
      SELECT 1 FROM employee_branch_assignments eba
      WHERE eba.company_id = e.company_id
        AND eba.employee_id = e.id
        AND eba.branch_id = $${idx++}
        AND eba.assignment_status = 'active'
    )`);
    values.push(filters.branch_id);
  }
  if (filters.search && String(filters.search).trim()) {
    const term = `%${String(filters.search).trim()}%`;
    conditions.push(`(
      e.employee_code ILIKE $${idx}
      OR e.first_name ILIKE $${idx}
      OR COALESCE(e.middle_name, '') ILIKE $${idx}
      OR COALESCE(e.last_name, '') ILIKE $${idx}
      OR COALESCE(e.email, '') ILIKE $${idx}
      OR COALESCE(e.mobile, '') ILIKE $${idx}
      OR COALESCE(d.department_name, '') ILIKE $${idx}
      OR COALESCE(ed.designation_name, '') ILIKE $${idx}
    )`);
    values.push(term);
    idx++;
  }

  return {
    whereClause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    values,
    nextIdx: idx,
  };
};

export const findEmployees = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);

  const countRes = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM employees e
      LEFT JOIN departments d ON d.company_id = e.company_id AND d.id = e.department_id
      LEFT JOIN employee_designations ed ON ed.company_id = e.company_id AND ed.id = e.designation_id
      ${whereClause}
    `,
    values
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'e.id';
  const order =
    String(filters.sortOrder || filters.sort_order || 'asc').toUpperCase() === 'DESC'
      ? 'DESC'
      : 'ASC';

  const res = await pool.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, e.id ASC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: res.rows, total, page, limit };
};

export const findAllEmployees = async (filters = {}) => {
  const pool = getPool();
  const { whereClause, values } = buildWhere(filters);
  const res = await pool.query(
    `${SELECT_BASE} ${whereClause} ORDER BY e.first_name ASC, e.id ASC`,
    values
  );
  return res.rows;
};

export const findEmployeeById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(`${SELECT_BASE} WHERE e.id = $1`, [id]);
  return res.rows[0] || null;
};

export const findEmployeeByCode = async (companyId, employeeCode, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `${SELECT_BASE} WHERE e.company_id = $1 AND LOWER(e.employee_code) = LOWER($2)`,
    [companyId, employeeCode]
  );
  return res.rows[0] || null;
};

export const findEmployeeRelations = async (companyId, employeeId, db = null) => {
  const client = db || getPool();
  const [branchRes, contactRes, bankRes, docRes, salaryRes, shiftRes] = await Promise.all([
    client.query(
      `
        SELECT eba.*, b.branch_code, b.branch_name
        FROM employee_branch_assignments eba
        JOIN branches b ON b.company_id = eba.company_id AND b.id = eba.branch_id
        WHERE eba.company_id = $1 AND eba.employee_id = $2
        ORDER BY eba.is_primary DESC, eba.effective_from DESC, eba.id DESC
      `,
      [companyId, employeeId]
    ),
    client.query(
      `
        SELECT *
        FROM employee_emergency_contacts
        WHERE company_id = $1 AND employee_id = $2
        ORDER BY is_primary DESC, id ASC
      `,
      [companyId, employeeId]
    ),
    client.query(
      `
        SELECT *
        FROM employee_bank_accounts
        WHERE company_id = $1 AND employee_id = $2
        ORDER BY is_primary DESC, is_active DESC, id ASC
      `,
      [companyId, employeeId]
    ),
    client.query(
      `
        SELECT *
        FROM employee_documents
        WHERE company_id = $1 AND employee_id = $2
        ORDER BY uploaded_at DESC, id DESC
      `,
      [companyId, employeeId]
    ),
    client.query(
      `
        SELECT *
        FROM employee_salary_history
        WHERE company_id = $1 AND employee_id = $2
        ORDER BY effective_from DESC, id DESC
      `,
      [companyId, employeeId]
    ),
    client.query(
      `
        SELECT esa.*, b.branch_code, b.branch_name, es.shift_code, es.shift_name, es.start_time, es.end_time
        FROM employee_shift_assignments esa
        JOIN branches b ON b.company_id = esa.company_id AND b.id = esa.branch_id
        JOIN employee_shifts es ON es.company_id = esa.company_id AND es.id = esa.shift_id
        WHERE esa.company_id = $1 AND esa.employee_id = $2
        ORDER BY esa.effective_from DESC, esa.id DESC
      `,
      [companyId, employeeId]
    ),
  ]);

  return {
    branch_assignments: branchRes.rows,
    emergency_contacts: contactRes.rows,
    bank_accounts: bankRes.rows,
    documents: docRes.rows,
    salary_history: salaryRes.rows,
    shift_assignments: shiftRes.rows,
  };
};

export const existsByCode = async (companyId, code, excludeId = null, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM employees
      WHERE company_id = $1 AND LOWER(employee_code) = LOWER($2)
      ${excludeId ? 'AND id <> $3' : ''}
    `,
    excludeId ? [companyId, code, excludeId] : [companyId, code]
  );
  return res.rowCount > 0;
};

export const existsByEmail = async (companyId, email, excludeId = null, db = null) => {
  if (!email) return false;
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM employees
      WHERE company_id = $1 AND LOWER(email) = LOWER($2)
      ${excludeId ? 'AND id <> $3' : ''}
    `,
    excludeId ? [companyId, email, excludeId] : [companyId, email]
  );
  return res.rowCount > 0;
};

export const existsByMobile = async (companyId, mobile, excludeId = null, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM employees
      WHERE company_id = $1 AND mobile = $2
      ${excludeId ? 'AND id <> $3' : ''}
    `,
    excludeId ? [companyId, mobile, excludeId] : [companyId, mobile]
  );
  return res.rowCount > 0;
};

export const createEmployee = async (data, client) => {
  const columns = [
    'company_id',
    'user_id',
    'employee_code',
    'first_name',
    'middle_name',
    'last_name',
    'email',
    'mobile',
    'alternate_mobile',
    'gender',
    'date_of_birth',
    'blood_group',
    'current_address_line1',
    'current_address_line2',
    'current_area',
    'current_city',
    'current_district',
    'current_state',
    'current_country',
    'current_postal_code',
    'permanent_address_line1',
    'permanent_address_line2',
    'permanent_area',
    'permanent_city',
    'permanent_district',
    'permanent_state',
    'permanent_country',
    'permanent_postal_code',
    'permanent_address_same_as_current',
    'joining_date',
    'confirmation_date',
    'leaving_date',
    'department_id',
    'designation_id',
    'employment_type',
    'employment_status',
    'reporting_manager_id',
    'profile_image_url',
    'profile_image_key',
    'notes',
    'created_by',
    'updated_by',
  ];

  const placeholders = columns.map((_, i) => `$${i + 1}`);
  const values = columns.map((col) => (data[col] !== undefined ? data[col] : null));

  const res = await client.query(
    `
      INSERT INTO employees (${columns.join(', ')})
      VALUES (${placeholders.join(', ')})
      RETURNING id
    `,
    values
  );

  return findEmployeeById(res.rows[0].id, client);
};

export const updateEmployee = async (id, data, client) => {
  const editableFields = [
    'user_id',
    'employee_code',
    'first_name',
    'middle_name',
    'last_name',
    'email',
    'mobile',
    'alternate_mobile',
    'gender',
    'date_of_birth',
    'blood_group',
    'current_address_line1',
    'current_address_line2',
    'current_area',
    'current_city',
    'current_district',
    'current_state',
    'current_country',
    'current_postal_code',
    'permanent_address_line1',
    'permanent_address_line2',
    'permanent_area',
    'permanent_city',
    'permanent_district',
    'permanent_state',
    'permanent_country',
    'permanent_postal_code',
    'permanent_address_same_as_current',
    'joining_date',
    'confirmation_date',
    'leaving_date',
    'department_id',
    'designation_id',
    'employment_type',
    'employment_status',
    'reporting_manager_id',
    'profile_image_url',
    'profile_image_key',
    'notes',
    'updated_by',
  ];

  const updates = [];
  const values = [];
  let idx = 1;

  for (const field of editableFields) {
    if (data[field] !== undefined) {
      updates.push(`${field} = $${idx++}`);
      values.push(data[field]);
    }
  }
  if (updates.length === 0) return findEmployeeById(id, client);

  updates.push('updated_at = NOW()');
  values.push(id);

  await client.query(`UPDATE employees SET ${updates.join(', ')} WHERE id = $${idx}`, values);
  return findEmployeeById(id, client);
};

export const isEmployeeReferenced = async (companyId, id, client) => {
  const res = await client.query(
    `
      SELECT (
        EXISTS (SELECT 1 FROM employees WHERE company_id = $1 AND reporting_manager_id = $2)
        OR EXISTS (SELECT 1 FROM employee_branch_assignments WHERE company_id = $1 AND employee_id = $2)
        OR EXISTS (SELECT 1 FROM employee_emergency_contacts WHERE company_id = $1 AND employee_id = $2)
        OR EXISTS (SELECT 1 FROM employee_bank_accounts WHERE company_id = $1 AND employee_id = $2)
        OR EXISTS (SELECT 1 FROM employee_documents WHERE company_id = $1 AND employee_id = $2)
        OR EXISTS (SELECT 1 FROM employee_salary_history WHERE company_id = $1 AND employee_id = $2)
        OR EXISTS (SELECT 1 FROM employee_shift_assignments WHERE company_id = $1 AND employee_id = $2)
        OR EXISTS (SELECT 1 FROM employee_attendance WHERE company_id = $1 AND employee_id = $2)
        OR EXISTS (SELECT 1 FROM employee_attendance_logs WHERE company_id = $1 AND employee_id = $2)
      ) AS referenced
    `,
    [companyId, id]
  );
  return Boolean(res.rows[0]?.referenced);
};

export const deleteEmployee = async (companyId, id, client) => {
  const res = await client.query(
    `DELETE FROM employees WHERE company_id = $1 AND id = $2 RETURNING id`,
    [companyId, id]
  );
  return res.rowCount > 0;
};

export const getEmployeeStats = async (companyId = null) => {
  const pool = getPool();
  const where = companyId !== null && companyId !== undefined ? `WHERE company_id = $1` : '';
  const values = companyId !== null && companyId !== undefined ? [companyId] : [];

  const res = await pool.query(
    `
      SELECT
        COUNT(*)::INT AS total_employees,
        COUNT(*) FILTER (WHERE employment_status = 'active')::INT AS active_employees,
        COUNT(*) FILTER (WHERE employment_status = 'inactive')::INT AS inactive_employees,
        COUNT(*) FILTER (WHERE employment_status IN ('resigned', 'terminated', 'retired'))::INT AS separated_employees,
        COUNT(*) FILTER (WHERE employment_type = 'permanent')::INT AS permanent_count,
        COUNT(*) FILTER (WHERE employment_type = 'probation')::INT AS probation_count,
        COUNT(*) FILTER (WHERE employment_type IN ('contract', 'temporary', 'part_time', 'intern'))::INT AS non_permanent_count
      FROM employees
      ${where}
    `,
    values
  );

  return (
    res.rows[0] || {
      total_employees: 0,
      active_employees: 0,
      inactive_employees: 0,
      separated_employees: 0,
      permanent_count: 0,
      probation_count: 0,
      non_permanent_count: 0,
    }
  );
};
