import { getDatabasePool } from '../../../database/connection.js';
import { POS_REGISTER_SORT_FIELDS } from './posRegister.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BASE = `
  SELECT
    pr.*,
    b.branch_code,
    b.branch_name,
    sl.location_code,
    sl.location_name,
    sl.location_type,
    prs.id AS active_session_id,
    prs.session_number AS active_session_number
  FROM pos_registers pr
  JOIN branches b ON pr.company_id = b.company_id AND pr.branch_id = b.id
  JOIN stock_locations sl ON pr.company_id = sl.company_id AND pr.stock_location_id = sl.id
  LEFT JOIN pos_register_sessions prs
    ON prs.company_id = pr.company_id
   AND prs.pos_register_id = pr.id
   AND prs.status = 'open'
`;

const VALID_SORT_COLUMNS = {
  [POS_REGISTER_SORT_FIELDS.ID]: 'pr.id',
  [POS_REGISTER_SORT_FIELDS.REGISTER_CODE]: 'pr.register_code',
  [POS_REGISTER_SORT_FIELDS.REGISTER_NAME]: 'pr.register_name',
  [POS_REGISTER_SORT_FIELDS.IS_ACTIVE]: 'pr.is_active',
  [POS_REGISTER_SORT_FIELDS.IS_DEFAULT]: 'pr.is_default',
  [POS_REGISTER_SORT_FIELDS.CREATED_AT]: 'pr.created_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`pr.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  const branchId = filters.branch_id || filters.branchId;
  if (branchId) {
    conditions.push(`pr.branch_id = $${idx++}`);
    values.push(branchId);
  }
  if (filters.stock_location_id) {
    conditions.push(`pr.stock_location_id = $${idx++}`);
    values.push(filters.stock_location_id);
  }
  if (filters.is_active !== undefined && filters.is_active !== null) {
    conditions.push(`pr.is_active = $${idx++}`);
    values.push(filters.is_active === true || filters.is_active === 'true');
  }
  if (filters.is_default !== undefined && filters.is_default !== null) {
    conditions.push(`pr.is_default = $${idx++}`);
    values.push(filters.is_default === true || filters.is_default === 'true');
  }
  if (filters.search && String(filters.search).trim()) {
    const term = `%${String(filters.search).trim()}%`;
    conditions.push(`(pr.register_code ILIKE $${idx} OR pr.register_name ILIKE $${idx})`);
    values.push(term);
    idx++;
  }

  return {
    whereClause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    values,
    nextIdx: idx,
  };
};

export const findPosRegisters = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(
    `SELECT COUNT(*)::INT AS total FROM pos_registers pr ${whereClause}`,
    values
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'pr.id';
  const order = String(filters.sortOrder || filters.sort_order || 'asc').toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

  const res = await pool.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY pr.is_default DESC, ${sortCol} ${order}
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: res.rows, total, page, limit };
};

export const findAllPosRegisters = async (filters = {}) => {
  const pool = getPool();
  const { whereClause, values } = buildWhere(filters);
  const res = await pool.query(
    `${SELECT_BASE} ${whereClause} ORDER BY pr.is_default DESC, pr.register_name ASC`,
    values
  );
  return res.rows;
};

export const findPosRegisterById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(`${SELECT_BASE} WHERE pr.id = $1`, [id]);
  return res.rows[0] || null;
};

export const existsByRegisterCode = async (
  companyId,
  branchId,
  registerCode,
  excludeId = null,
  db = null
) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM pos_registers
      WHERE company_id = $1 AND branch_id = $2 AND LOWER(register_code) = LOWER($3)
      ${excludeId ? 'AND id <> $4' : ''}
    `,
    excludeId ? [companyId, branchId, registerCode, excludeId] : [companyId, branchId, registerCode]
  );
  return res.rowCount > 0;
};

export const clearDefaultForBranch = async (companyId, branchId, excludeId = null, client) => {
  await client.query(
    `
      UPDATE pos_registers
      SET is_default = FALSE, updated_at = NOW()
      WHERE company_id = $1 AND branch_id = $2 AND is_default = TRUE
      ${excludeId ? 'AND id <> $3' : ''}
    `,
    excludeId ? [companyId, branchId, excludeId] : [companyId, branchId]
  );
};

export const createPosRegister = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO pos_registers (
        company_id, branch_id, register_code, register_name,
        stock_location_id, is_active, is_default, created_by, updated_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING id
    `,
    [
      data.company_id,
      data.branch_id,
      data.register_code,
      data.register_name,
      data.stock_location_id,
      data.is_active ?? true,
      data.is_default ?? false,
      data.created_by ?? null,
      data.updated_by ?? null,
    ]
  );
  return findPosRegisterById(res.rows[0].id, client);
};

export const updatePosRegister = async (id, data, client) => {
  const fields = ['register_code', 'register_name', 'stock_location_id', 'is_active', 'is_default', 'updated_by'];
  const updates = [];
  const values = [];
  let idx = 1;

  for (const field of fields) {
    if (data[field] !== undefined) {
      updates.push(`${field} = $${idx++}`);
      values.push(data[field]);
    }
  }
  if (updates.length === 0) return findPosRegisterById(id, client);

  updates.push('updated_at = NOW()');
  values.push(id);
  await client.query(`UPDATE pos_registers SET ${updates.join(', ')} WHERE id = $${idx}`, values);
  return findPosRegisterById(id, client);
};

export const isPosRegisterReferenced = async (companyId, id, client) => {
  const res = await client.query(
    `
      SELECT (
        EXISTS (SELECT 1 FROM pos_register_sessions WHERE company_id = $1 AND pos_register_id = $2)
        OR EXISTS (SELECT 1 FROM sales WHERE company_id = $1 AND pos_register_id = $2)
      ) AS referenced
    `,
    [companyId, id]
  );
  return Boolean(res.rows[0]?.referenced);
};

export const deletePosRegister = async (companyId, id, client) => {
  const res = await client.query(
    `DELETE FROM pos_registers WHERE company_id = $1 AND id = $2 RETURNING id`,
    [companyId, id]
  );
  return res.rowCount > 0;
};

export const getPosRegisterStats = async (companyId = null, branchId = null) => {
  const pool = getPool();
  const conditions = [];
  const values = [];
  let idx = 1;
  if (companyId !== null && companyId !== undefined) {
    conditions.push(`pr.company_id = $${idx++}`);
    values.push(companyId);
  }
  if (branchId) {
    conditions.push(`pr.branch_id = $${idx++}`);
    values.push(branchId);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const res = await pool.query(
    `
      SELECT
        COUNT(*)::INT AS total_registers,
        COUNT(*) FILTER (WHERE pr.is_active = TRUE)::INT AS active_registers,
        COUNT(*) FILTER (WHERE prs.id IS NOT NULL)::INT AS open_sessions_count
      FROM pos_registers pr
      LEFT JOIN pos_register_sessions prs
        ON prs.company_id = pr.company_id
       AND prs.pos_register_id = pr.id
       AND prs.status = 'open'
      ${where}
    `,
    values
  );
  return res.rows[0] || { total_registers: 0, active_registers: 0, open_sessions_count: 0 };
};
