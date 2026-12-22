import { getDatabasePool } from '../../../database/connection.js';
import { SHIFT_SORT_FIELDS } from './employeeShift.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BASE = `
  SELECT
    es.*,
    c.company_name,
    (
      SELECT COUNT(*)::INT
      FROM employee_shift_assignments esa
      WHERE esa.company_id = es.company_id
        AND esa.shift_id = es.id
        AND esa.assignment_status = 'active'
    ) AS active_assignments_count
  FROM employee_shifts es
  JOIN companies c ON c.id = es.company_id
`;

const VALID_SORT_COLUMNS = {
  [SHIFT_SORT_FIELDS.ID]: 'es.id',
  [SHIFT_SORT_FIELDS.SHIFT_CODE]: 'es.shift_code',
  [SHIFT_SORT_FIELDS.SHIFT_NAME]: 'es.shift_name',
  [SHIFT_SORT_FIELDS.START_TIME]: 'es.start_time',
  [SHIFT_SORT_FIELDS.END_TIME]: 'es.end_time',
  [SHIFT_SORT_FIELDS.IS_ACTIVE]: 'es.is_active',
  [SHIFT_SORT_FIELDS.CREATED_AT]: 'es.created_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`es.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.is_active !== undefined && filters.is_active !== null) {
    conditions.push(`es.is_active = $${idx++}`);
    values.push(filters.is_active === true || filters.is_active === 'true');
  }
  if (filters.search && String(filters.search).trim()) {
    const term = `%${String(filters.search).trim()}%`;
    conditions.push(`(
      es.shift_code ILIKE $${idx}
      OR es.shift_name ILIKE $${idx}
      OR COALESCE(es.description, '') ILIKE $${idx}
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

export const findShifts = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(
    `SELECT COUNT(*)::INT AS total FROM employee_shifts es ${whereClause}`,
    values
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'es.id';
  const order =
    String(filters.sortOrder || filters.sort_order || 'asc').toUpperCase() === 'DESC'
      ? 'DESC'
      : 'ASC';

  const res = await pool.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, es.id ASC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: res.rows, total, page, limit };
};

export const findAllShifts = async (filters = {}) => {
  const pool = getPool();
  const { whereClause, values } = buildWhere(filters);
  const res = await pool.query(
    `${SELECT_BASE} ${whereClause} ORDER BY es.start_time ASC, es.id ASC`,
    values
  );
  return res.rows;
};

export const findShiftById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(`${SELECT_BASE} WHERE es.id = $1`, [id]);
  return res.rows[0] || null;
};

export const existsByCode = async (companyId, code, excludeId = null, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM employee_shifts
      WHERE company_id = $1 AND LOWER(shift_code) = LOWER($2)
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
      SELECT id FROM employee_shifts
      WHERE company_id = $1 AND LOWER(shift_name) = LOWER($2)
      ${excludeId ? 'AND id <> $3' : ''}
    `,
    excludeId ? [companyId, name, excludeId] : [companyId, name]
  );
  return res.rowCount > 0;
};

export const createShift = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO employee_shifts (
        company_id, shift_code, shift_name, start_time, end_time,
        break_minutes, grace_minutes, description, is_active,
        created_by, updated_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING id
    `,
    [
      data.company_id,
      data.shift_code,
      data.shift_name,
      data.start_time,
      data.end_time,
      data.break_minutes ?? 0,
      data.grace_minutes ?? 0,
      data.description ?? null,
      data.is_active ?? true,
      data.created_by ?? null,
      data.updated_by ?? null,
    ]
  );
  return findShiftById(res.rows[0].id, client);
};

export const updateShift = async (id, data, client) => {
  const fields = [
    'shift_code',
    'shift_name',
    'start_time',
    'end_time',
    'break_minutes',
    'grace_minutes',
    'description',
    'is_active',
    'updated_by',
  ];
  const updates = [];
  const values = [];
  let idx = 1;

  for (const field of fields) {
    if (data[field] !== undefined) {
      updates.push(`${field} = $${idx++}`);
      values.push(data[field]);
    }
  }
  if (updates.length === 0) return findShiftById(id, client);

  updates.push('updated_at = NOW()');
  values.push(id);

  await client.query(`UPDATE employee_shifts SET ${updates.join(', ')} WHERE id = $${idx}`, values);
  return findShiftById(id, client);
};

export const isShiftReferenced = async (companyId, id, client) => {
  const res = await client.query(
    `
      SELECT (
        EXISTS (
          SELECT 1 FROM employee_shift_assignments
          WHERE company_id = $1 AND shift_id = $2
        )
        OR EXISTS (
          SELECT 1 FROM employee_attendance
          WHERE company_id = $1 AND shift_id = $2
        )
      ) AS referenced
    `,
    [companyId, id]
  );
  return Boolean(res.rows[0]?.referenced);
};

export const deleteShift = async (companyId, id, client) => {
  const res = await client.query(
    `DELETE FROM employee_shifts WHERE company_id = $1 AND id = $2 RETURNING id`,
    [companyId, id]
  );
  return res.rowCount > 0;
};

export const getShiftStats = async (companyId = null) => {
  const pool = getPool();
  const where = companyId !== null && companyId !== undefined ? `WHERE company_id = $1` : '';
  const values = companyId !== null && companyId !== undefined ? [companyId] : [];

  const res = await pool.query(
    `
      SELECT
        COUNT(*)::INT AS total_shifts,
        COUNT(*) FILTER (WHERE is_active = TRUE)::INT AS active_shifts,
        COUNT(*) FILTER (WHERE is_active = FALSE)::INT AS inactive_shifts
      FROM employee_shifts
      ${where}
    `,
    values
  );
  return (
    res.rows[0] || {
      total_shifts: 0,
      active_shifts: 0,
      inactive_shifts: 0,
    }
  );
};
