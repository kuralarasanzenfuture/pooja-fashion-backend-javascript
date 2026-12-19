import { getDatabasePool } from '../../../database/connection.js';
import { BRANCH_ASSIGNMENT_SORT_FIELDS } from './employeeBranchAssignment.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BASE = `
  SELECT
    eba.*,
    e.employee_code,
    NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name,
    b.branch_code,
    b.branch_name
  FROM employee_branch_assignments eba
  JOIN employees e ON e.company_id = eba.company_id AND e.id = eba.employee_id
  JOIN branches b ON b.company_id = eba.company_id AND b.id = eba.branch_id
`;

const VALID_SORT_COLUMNS = {
  [BRANCH_ASSIGNMENT_SORT_FIELDS.ID]: 'eba.id',
  [BRANCH_ASSIGNMENT_SORT_FIELDS.EMPLOYEE_ID]: 'eba.employee_id',
  [BRANCH_ASSIGNMENT_SORT_FIELDS.BRANCH_ID]: 'eba.branch_id',
  [BRANCH_ASSIGNMENT_SORT_FIELDS.EFFECTIVE_FROM]: 'eba.effective_from',
  [BRANCH_ASSIGNMENT_SORT_FIELDS.IS_PRIMARY]: 'eba.is_primary',
  [BRANCH_ASSIGNMENT_SORT_FIELDS.ASSIGNMENT_STATUS]: 'eba.assignment_status',
  [BRANCH_ASSIGNMENT_SORT_FIELDS.CREATED_AT]: 'eba.created_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`eba.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.employee_id) {
    conditions.push(`eba.employee_id = $${idx++}`);
    values.push(filters.employee_id);
  }
  if (filters.branch_id) {
    conditions.push(`eba.branch_id = $${idx++}`);
    values.push(filters.branch_id);
  }
  if (filters.assignment_status) {
    conditions.push(`eba.assignment_status = $${idx++}`);
    values.push(filters.assignment_status);
  }
  if (filters.is_primary !== undefined && filters.is_primary !== null) {
    conditions.push(`eba.is_primary = $${idx++}`);
    values.push(filters.is_primary === true || filters.is_primary === 'true');
  }
  if (filters.search && String(filters.search).trim()) {
    const term = `%${String(filters.search).trim()}%`;
    conditions.push(`(
      e.employee_code ILIKE $${idx}
      OR e.first_name ILIKE $${idx}
      OR COALESCE(e.last_name, '') ILIKE $${idx}
      OR b.branch_code ILIKE $${idx}
      OR b.branch_name ILIKE $${idx}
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

export const findAssignments = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM employee_branch_assignments eba
      JOIN employees e ON e.company_id = eba.company_id AND e.id = eba.employee_id
      JOIN branches b ON b.company_id = eba.company_id AND b.id = eba.branch_id
      ${whereClause}
    `,
    values
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'eba.id';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const res = await pool.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, eba.id DESC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: res.rows, total, page, limit };
};

export const findAllAssignments = async (filters = {}) => {
  const pool = getPool();
  const { whereClause, values } = buildWhere(filters);
  const res = await pool.query(
    `${SELECT_BASE} ${whereClause} ORDER BY eba.is_primary DESC, eba.effective_from DESC, eba.id DESC`,
    values
  );
  return res.rows;
};

export const findAssignmentsByEmployeeId = async (companyId, employeeId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `${SELECT_BASE} WHERE eba.company_id = $1 AND eba.employee_id = $2 ORDER BY eba.is_primary DESC, eba.effective_from DESC, eba.id DESC`,
    [companyId, employeeId]
  );
  return res.rows;
};

export const findAssignmentById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(`${SELECT_BASE} WHERE eba.id = $1`, [id]);
  return res.rows[0] || null;
};

export const clearPrimaryBranch = async (companyId, employeeId, excludeId = null, client) => {
  await client.query(
    `
      UPDATE employee_branch_assignments
      SET is_primary = FALSE
      WHERE company_id = $1 AND employee_id = $2 AND is_primary = TRUE
      ${excludeId ? 'AND id <> $3' : ''}
    `,
    excludeId ? [companyId, employeeId, excludeId] : [companyId, employeeId]
  );
};

export const createAssignment = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO employee_branch_assignments (
        company_id, employee_id, branch_id, is_primary,
        effective_from, effective_to, assignment_status, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id
    `,
    [
      data.company_id,
      data.employee_id,
      data.branch_id,
      Boolean(data.is_primary),
      data.effective_from,
      data.effective_to ?? null,
      data.assignment_status ?? 'active',
      data.created_by ?? null,
    ]
  );
  return findAssignmentById(res.rows[0].id, client);
};

export const updateAssignment = async (id, data, client) => {
  const fields = ['branch_id', 'is_primary', 'effective_from', 'effective_to', 'assignment_status'];
  const updates = [];
  const values = [];
  let idx = 1;

  for (const field of fields) {
    if (data[field] !== undefined) {
      updates.push(`${field} = $${idx++}`);
      values.push(data[field]);
    }
  }
  if (updates.length === 0) return findAssignmentById(id, client);

  values.push(id);
  await client.query(
    `UPDATE employee_branch_assignments SET ${updates.join(', ')} WHERE id = $${idx}`,
    values
  );
  return findAssignmentById(id, client);
};

export const deleteAssignment = async (companyId, id, client) => {
  const res = await client.query(
    `DELETE FROM employee_branch_assignments WHERE company_id = $1 AND id = $2 RETURNING id`,
    [companyId, id]
  );
  return res.rowCount > 0;
};
