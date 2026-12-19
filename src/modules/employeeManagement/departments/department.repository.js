import { getDatabasePool } from '../../../database/connection.js';
import { DEPARTMENT_SORT_FIELDS } from './department.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BASE = `
  SELECT
    d.*,
    c.company_name,
    (
      SELECT COUNT(*)::INT
      FROM employee_designations ed
      WHERE ed.company_id = d.company_id AND ed.department_id = d.id
    ) AS designations_count,
    (
      SELECT COUNT(*)::INT
      FROM employees e
      WHERE e.company_id = d.company_id
        AND e.department_id = d.id
    ) AS employees_count
  FROM departments d
  JOIN companies c ON c.id = d.company_id
`;

const VALID_SORT_COLUMNS = {
  [DEPARTMENT_SORT_FIELDS.ID]: 'd.id',
  [DEPARTMENT_SORT_FIELDS.DEPARTMENT_CODE]: 'd.department_code',
  [DEPARTMENT_SORT_FIELDS.DEPARTMENT_NAME]: 'd.department_name',
  [DEPARTMENT_SORT_FIELDS.IS_ACTIVE]: 'd.is_active',
  [DEPARTMENT_SORT_FIELDS.CREATED_AT]: 'd.created_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`d.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.is_active !== undefined && filters.is_active !== null) {
    conditions.push(`d.is_active = $${idx++}`);
    values.push(filters.is_active === true || filters.is_active === 'true');
  }
  if (filters.search && String(filters.search).trim()) {
    const term = `%${String(filters.search).trim()}%`;
    conditions.push(`(d.department_code ILIKE $${idx} OR d.department_name ILIKE $${idx} OR COALESCE(d.description, '') ILIKE $${idx})`);
    values.push(term);
    idx++;
  }

  return {
    whereClause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    values,
    nextIdx: idx,
  };
};

export const findDepartments = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(`SELECT COUNT(*)::INT AS total FROM departments d ${whereClause}`, values);
  const total = Number(countRes.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'd.id';
  const order = String(filters.sortOrder || filters.sort_order || 'asc').toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

  const res = await pool.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: res.rows, total, page, limit };
};

export const findAllDepartments = async (filters = {}) => {
  const pool = getPool();
  const { whereClause, values } = buildWhere(filters);
  const res = await pool.query(
    `${SELECT_BASE} ${whereClause} ORDER BY d.department_name ASC, d.id ASC`,
    values
  );
  return res.rows;
};

export const findDepartmentById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(`${SELECT_BASE} WHERE d.id = $1`, [id]);
  return res.rows[0] || null;
};

export const existsByCode = async (companyId, code, excludeId = null, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM departments
      WHERE company_id = $1 AND LOWER(department_code) = LOWER($2)
      ${excludeId ? 'AND id <> $3' : ''}
    `,
    excludeId ? [companyId, code, excludeId] : [companyId, code]
  );
  return res.rowCount > 0;
};

export const existsByName = async (companyId, name, excludeId = null, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM departments
      WHERE company_id = $1 AND LOWER(department_name) = LOWER($2)
      ${excludeId ? 'AND id <> $3' : ''}
    `,
    excludeId ? [companyId, name, excludeId] : [companyId, name]
  );
  return res.rowCount > 0;
};

export const createDepartment = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO departments (
        company_id, department_code, department_name, description,
        is_active, created_by, updated_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id
    `,
    [
      data.company_id,
      data.department_code,
      data.department_name,
      data.description ?? null,
      data.is_active ?? true,
      data.created_by ?? null,
      data.updated_by ?? null,
    ]
  );
  return findDepartmentById(res.rows[0].id, client);
};

export const updateDepartment = async (id, data, client) => {
  const fields = ['department_code', 'department_name', 'description', 'is_active', 'updated_by'];
  const updates = [];
  const values = [];
  let idx = 1;

  for (const field of fields) {
    if (data[field] !== undefined) {
      updates.push(`${field} = $${idx++}`);
      values.push(data[field]);
    }
  }
  if (updates.length === 0) return findDepartmentById(id, client);

  updates.push('updated_at = NOW()');
  values.push(id);
  await client.query(`UPDATE departments SET ${updates.join(', ')} WHERE id = $${idx}`, values);
  return findDepartmentById(id, client);
};

export const isDepartmentReferenced = async (companyId, id, _departmentName, client) => {
  const res = await client.query(
    `
      SELECT (
        EXISTS (SELECT 1 FROM employee_designations WHERE company_id = $1 AND department_id = $2)
        OR EXISTS (SELECT 1 FROM employees WHERE company_id = $1 AND department_id = $2)
      ) AS referenced
    `,
    [companyId, id]
  );
  return Boolean(res.rows[0]?.referenced);
};

export const deleteDepartment = async (companyId, id, client) => {
  const res = await client.query(
    `DELETE FROM departments WHERE company_id = $1 AND id = $2 RETURNING id`,
    [companyId, id]
  );
  return res.rowCount > 0;
};

export const getDepartmentStats = async (companyId = null) => {
  const pool = getPool();
  const where = companyId !== null && companyId !== undefined ? `WHERE company_id = $1` : '';
  const values = companyId !== null && companyId !== undefined ? [companyId] : [];

  const res = await pool.query(
    `
      SELECT
        COUNT(*)::INT AS total_departments,
        COUNT(*) FILTER (WHERE is_active = TRUE)::INT AS active_departments,
        COUNT(*) FILTER (WHERE is_active = FALSE)::INT AS inactive_departments
      FROM departments
      ${where}
    `,
    values
  );
  return res.rows[0] || { total_departments: 0, active_departments: 0, inactive_departments: 0 };
};
