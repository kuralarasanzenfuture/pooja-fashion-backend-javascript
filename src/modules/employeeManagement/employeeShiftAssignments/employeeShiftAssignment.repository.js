import { getDatabasePool } from '../../../database/connection.js';
import { SHIFT_ASSIGNMENT_SORT_FIELDS } from './employeeShiftAssignment.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BASE = `
  SELECT
    esa.*,
    e.employee_code,
    NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name,
    b.branch_code,
    b.branch_name,
    es.shift_code,
    es.shift_name,
    es.start_time,
    es.end_time
  FROM employee_shift_assignments esa
  JOIN employees e ON e.company_id = esa.company_id AND e.id = esa.employee_id
  JOIN branches b ON b.company_id = esa.company_id AND b.id = esa.branch_id
  JOIN employee_shifts es ON es.company_id = esa.company_id AND es.id = esa.shift_id
`;

const VALID_SORT_COLUMNS = {
  [SHIFT_ASSIGNMENT_SORT_FIELDS.ID]: 'esa.id',
  [SHIFT_ASSIGNMENT_SORT_FIELDS.EMPLOYEE_ID]: 'esa.employee_id',
  [SHIFT_ASSIGNMENT_SORT_FIELDS.BRANCH_ID]: 'esa.branch_id',
  [SHIFT_ASSIGNMENT_SORT_FIELDS.SHIFT_ID]: 'esa.shift_id',
  [SHIFT_ASSIGNMENT_SORT_FIELDS.EFFECTIVE_FROM]: 'esa.effective_from',
  [SHIFT_ASSIGNMENT_SORT_FIELDS.ASSIGNMENT_STATUS]: 'esa.assignment_status',
  [SHIFT_ASSIGNMENT_SORT_FIELDS.CREATED_AT]: 'esa.created_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`esa.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.employee_id) {
    conditions.push(`esa.employee_id = $${idx++}`);
    values.push(filters.employee_id);
  }
  if (filters.branch_id) {
    conditions.push(`esa.branch_id = $${idx++}`);
    values.push(filters.branch_id);
  }
  if (filters.shift_id) {
    conditions.push(`esa.shift_id = $${idx++}`);
    values.push(filters.shift_id);
  }
  if (filters.assignment_status) {
    conditions.push(`esa.assignment_status = $${idx++}`);
    values.push(filters.assignment_status);
  }
  if (filters.search && String(filters.search).trim()) {
    const term = `%${String(filters.search).trim()}%`;
    conditions.push(`(
      e.employee_code ILIKE $${idx}
      OR e.first_name ILIKE $${idx}
      OR COALESCE(e.last_name, '') ILIKE $${idx}
      OR b.branch_code ILIKE $${idx}
      OR b.branch_name ILIKE $${idx}
      OR es.shift_code ILIKE $${idx}
      OR es.shift_name ILIKE $${idx}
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

export const findShiftAssignments = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM employee_shift_assignments esa
      JOIN employees e ON e.company_id = esa.company_id AND e.id = esa.employee_id
      JOIN branches b ON b.company_id = esa.company_id AND b.id = esa.branch_id
      JOIN employee_shifts es ON es.company_id = esa.company_id AND es.id = esa.shift_id
      ${whereClause}
    `,
    values
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'esa.id';
  const order =
    String(filters.sortOrder || filters.sort_order || 'asc').toUpperCase() === 'DESC'
      ? 'DESC'
      : 'ASC';

  const res = await pool.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, esa.id ASC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: res.rows, total, page, limit };
};

export const findAllShiftAssignments = async (filters = {}) => {
  const pool = getPool();
  const { whereClause, values } = buildWhere(filters);
  const res = await pool.query(
    `${SELECT_BASE} ${whereClause} ORDER BY esa.effective_from DESC, esa.id ASC`,
    values
  );
  return res.rows;
};

export const findShiftAssignmentsByEmployeeId = async (companyId, employeeId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `${SELECT_BASE} WHERE esa.company_id = $1 AND esa.employee_id = $2 ORDER BY esa.effective_from DESC, esa.id DESC`,
    [companyId, employeeId]
  );
  return res.rows;
};

export const findShiftAssignmentsByShiftId = async (companyId, shiftId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `${SELECT_BASE} WHERE esa.company_id = $1 AND esa.shift_id = $2 ORDER BY esa.effective_from DESC, esa.id DESC`,
    [companyId, shiftId]
  );
  return res.rows;
};

export const findShiftAssignmentById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(`${SELECT_BASE} WHERE esa.id = $1`, [id]);
  return res.rows[0] || null;
};

export const closePreviousActiveShiftAssignments = async (
  companyId,
  employeeId,
  previousEffectiveTo,
  beforeDate,
  client
) => {
  if (!previousEffectiveTo || !beforeDate) return;
  await client.query(
    `
      UPDATE employee_shift_assignments
      SET assignment_status = 'inactive',
          effective_to = COALESCE(effective_to, $1)
      WHERE company_id = $2
        AND employee_id = $3
        AND assignment_status = 'active'
        AND effective_from < $4
    `,
    [previousEffectiveTo, companyId, employeeId, beforeDate]
  );
};

export const createShiftAssignment = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO employee_shift_assignments (
        company_id, employee_id, branch_id, shift_id,
        effective_from, effective_to, assignment_status, assigned_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id
    `,
    [
      data.company_id,
      data.employee_id,
      data.branch_id,
      data.shift_id,
      data.effective_from,
      data.effective_to ?? null,
      data.assignment_status ?? 'active',
      data.assigned_by ?? null,
    ]
  );
  return findShiftAssignmentById(res.rows[0].id, client);
};

export const updateShiftAssignment = async (id, data, client) => {
  const fields = ['branch_id', 'shift_id', 'effective_from', 'effective_to', 'assignment_status'];
  const updates = [];
  const values = [];
  let idx = 1;

  for (const field of fields) {
    if (data[field] !== undefined) {
      updates.push(`${field} = $${idx++}`);
      values.push(data[field]);
    }
  }
  if (updates.length === 0) return findShiftAssignmentById(id, client);

  values.push(id);
  await client.query(
    `UPDATE employee_shift_assignments SET ${updates.join(', ')} WHERE id = $${idx}`,
    values
  );
  return findShiftAssignmentById(id, client);
};

export const deleteShiftAssignment = async (companyId, id, client) => {
  const res = await client.query(
    `DELETE FROM employee_shift_assignments WHERE company_id = $1 AND id = $2 RETURNING id`,
    [companyId, id]
  );
  return res.rowCount > 0;
};

export const getShiftAssignmentStats = async (companyId = null) => {
  const pool = getPool();
  const where = companyId !== null && companyId !== undefined ? `WHERE company_id = $1` : '';
  const values = companyId !== null && companyId !== undefined ? [companyId] : [];

  const res = await pool.query(
    `
      SELECT
        COUNT(*)::INT AS total_assignments,
        COUNT(*) FILTER (WHERE assignment_status = 'active')::INT AS active_assignments,
        COUNT(*) FILTER (WHERE assignment_status = 'inactive')::INT AS inactive_assignments,
        COUNT(DISTINCT employee_id)::INT AS assigned_employees
      FROM employee_shift_assignments
      ${where}
    `,
    values
  );
  return (
    res.rows[0] || {
      total_assignments: 0,
      active_assignments: 0,
      inactive_assignments: 0,
      assigned_employees: 0,
    }
  );
};
