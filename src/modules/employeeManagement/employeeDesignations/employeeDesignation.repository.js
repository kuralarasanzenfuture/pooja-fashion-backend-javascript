import { getDatabasePool } from '../../../database/connection.js';
import { DESIGNATION_SORT_FIELDS } from './employeeDesignation.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BASE = `
  SELECT
    ed.*,
    c.company_name,
    d.department_code,
    d.department_name,
    (
      SELECT COUNT(*)::INT
      FROM employees e
      WHERE e.company_id = ed.company_id
        AND e.designation_id = ed.id
    ) AS employees_count
  FROM employee_designations ed
  JOIN companies c ON c.id = ed.company_id
  LEFT JOIN departments d ON d.company_id = ed.company_id AND d.id = ed.department_id
`;

const VALID_SORT_COLUMNS = {
  [DESIGNATION_SORT_FIELDS.ID]: 'ed.id',
  [DESIGNATION_SORT_FIELDS.DESIGNATION_CODE]: 'ed.designation_code',
  [DESIGNATION_SORT_FIELDS.DESIGNATION_NAME]: 'ed.designation_name',
  [DESIGNATION_SORT_FIELDS.DEPARTMENT_ID]: 'ed.department_id',
  [DESIGNATION_SORT_FIELDS.IS_ACTIVE]: 'ed.is_active',
  [DESIGNATION_SORT_FIELDS.CREATED_AT]: 'ed.created_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`ed.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.department_id) {
    conditions.push(`ed.department_id = $${idx++}`);
    values.push(filters.department_id);
  }
  if (filters.is_active !== undefined && filters.is_active !== null) {
    conditions.push(`ed.is_active = $${idx++}`);
    values.push(filters.is_active === true || filters.is_active === 'true');
  }
  if (filters.search && String(filters.search).trim()) {
    const term = `%${String(filters.search).trim()}%`;
    conditions.push(`(
      ed.designation_code ILIKE $${idx}
      OR ed.designation_name ILIKE $${idx}
      OR COALESCE(d.department_name, '') ILIKE $${idx}
      OR COALESCE(ed.description, '') ILIKE $${idx}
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

export const findDesignations = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM employee_designations ed
      LEFT JOIN departments d ON d.company_id = ed.company_id AND d.id = ed.department_id
      ${whereClause}
    `,
    values
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'ed.id';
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

export const findAllDesignations = async (filters = {}) => {
  const pool = getPool();
  const { whereClause, values } = buildWhere(filters);
  const res = await pool.query(
    `${SELECT_BASE} ${whereClause} ORDER BY ed.designation_name ASC, ed.id ASC`,
    values
  );
  return res.rows;
};

export const findDesignationsByDepartment = async (companyId, departmentId) => {
  const pool = getPool();
  const res = await pool.query(
    `
      ${SELECT_BASE}
      WHERE ed.company_id = $1 AND ed.department_id = $2
      ORDER BY ed.designation_name ASC, ed.id ASC
    `,
    [companyId, departmentId]
  );
  return res.rows;
};

export const findDesignationById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(`${SELECT_BASE} WHERE ed.id = $1`, [id]);
  return res.rows[0] || null;
};

export const existsByCode = async (companyId, code, excludeId = null, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM employee_designations
      WHERE company_id = $1 AND LOWER(designation_code) = LOWER($2)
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
      SELECT id FROM employee_designations
      WHERE company_id = $1 AND LOWER(designation_name) = LOWER($2)
      ${excludeId ? 'AND id <> $3' : ''}
    `,
    excludeId ? [companyId, name, excludeId] : [companyId, name]
  );
  return res.rowCount > 0;
};

export const createDesignation = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO employee_designations (
        company_id, department_id, designation_code, designation_name,
        description, is_active, created_by, updated_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id
    `,
    [
      data.company_id,
      data.department_id ?? null,
      data.designation_code,
      data.designation_name,
      data.description ?? null,
      data.is_active ?? true,
      data.created_by ?? null,
      data.updated_by ?? null,
    ]
  );
  return findDesignationById(res.rows[0].id, client);
};

export const updateDesignation = async (id, data, client) => {
  const fields = ['department_id', 'designation_code', 'designation_name', 'description', 'is_active', 'updated_by'];
  const updates = [];
  const values = [];
  let idx = 1;

  for (const field of fields) {
    if (data[field] !== undefined) {
      updates.push(`${field} = $${idx++}`);
      values.push(data[field]);
    }
  }
  if (updates.length === 0) return findDesignationById(id, client);

  updates.push('updated_at = NOW()');
  values.push(id);
  await client.query(
    `UPDATE employee_designations SET ${updates.join(', ')} WHERE id = $${idx}`,
    values
  );
  return findDesignationById(id, client);
};

export const isDesignationReferenced = async (
  companyId,
  _designationName,
  client,
  designationId = null
) => {
  if (!designationId) return false;
  const res = await client.query(
    `
      SELECT EXISTS (
        SELECT 1 FROM employees
        WHERE company_id = $1 AND designation_id = $2
      ) AS referenced
    `,
    [companyId, designationId]
  );
  return Boolean(res.rows[0]?.referenced);
};

export const deleteDesignation = async (companyId, id, client) => {
  const res = await client.query(
    `DELETE FROM employee_designations WHERE company_id = $1 AND id = $2 RETURNING id`,
    [companyId, id]
  );
  return res.rowCount > 0;
};

export const getDesignationStats = async (companyId = null) => {
  const pool = getPool();
  const where = companyId !== null && companyId !== undefined ? `WHERE company_id = $1` : '';
  const values = companyId !== null && companyId !== undefined ? [companyId] : [];

  const res = await pool.query(
    `
      SELECT
        COUNT(*)::INT AS total_designations,
        COUNT(*) FILTER (WHERE is_active = TRUE)::INT AS active_designations,
        COUNT(*) FILTER (WHERE is_active = FALSE)::INT AS inactive_designations,
        COUNT(*) FILTER (WHERE department_id IS NOT NULL)::INT AS department_linked_count
      FROM employee_designations
      ${where}
    `,
    values
  );
  return res.rows[0] || {
    total_designations: 0,
    active_designations: 0,
    inactive_designations: 0,
    department_linked_count: 0,
  };
};
