import { getDatabasePool } from '../../../database/connection.js';
import { SUPPLIER_GROUP_SORT_FIELDS } from './supplierGroup.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_SUPPLIER_GROUP_BASE = `
  SELECT
    sg.id,
    sg.company_id,
    comp.company_name,
    comp.company_code,
    sg.group_code,
    sg.group_name,
    sg.description,
    sg.default_credit_limit,
    sg.default_credit_days,
    sg.is_active,
    sg.created_by,
    sg.updated_by,
    sg.created_at,
    sg.updated_at,
    COALESCE(sup_cnt.total_suppliers, 0)::INT AS supplier_count
  FROM supplier_groups sg
  JOIN companies comp ON sg.company_id = comp.id
  LEFT JOIN (
    SELECT supplier_group_id, COUNT(*) AS total_suppliers
    FROM suppliers
    GROUP BY supplier_group_id
  ) sup_cnt ON sup_cnt.supplier_group_id = sg.id
`;

const VALID_SORT_COLUMNS = {
  [SUPPLIER_GROUP_SORT_FIELDS.ID]: 'sg.id',
  [SUPPLIER_GROUP_SORT_FIELDS.GROUP_CODE]: 'sg.group_code',
  [SUPPLIER_GROUP_SORT_FIELDS.GROUP_NAME]: 'sg.group_name',
  [SUPPLIER_GROUP_SORT_FIELDS.DEFAULT_CREDIT_LIMIT]: 'sg.default_credit_limit',
  [SUPPLIER_GROUP_SORT_FIELDS.DEFAULT_CREDIT_DAYS]: 'sg.default_credit_days',
  [SUPPLIER_GROUP_SORT_FIELDS.IS_ACTIVE]: 'sg.is_active',
  [SUPPLIER_GROUP_SORT_FIELDS.CREATED_AT]: 'sg.created_at',
};

const buildWhereClause = (filters = {}) => {
  const { company_id, is_active, search } = filters;
  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`sg.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (is_active !== undefined && is_active !== null) {
    conditions.push(`sg.is_active = $${idx++}`);
    values.push(is_active);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      sg.group_code ILIKE $${idx}
      OR sg.group_name ILIKE $${idx}
      OR COALESCE(sg.description, '') ILIKE $${idx}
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

export const findSupplierGroups = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `SELECT COUNT(*)::INT AS total FROM supplier_groups sg ${whereClause}`,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'sg.group_name';
  const order =
    String(filters.sortOrder || filters.sort_order || 'asc').toUpperCase() === 'DESC'
      ? 'DESC'
      : 'ASC';

  const rowsResult = await pool.query(
    `
      ${SELECT_SUPPLIER_GROUP_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, sg.id ASC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findAllSupplierGroups = async (filters = {}) => {
  const pool = getPool();
  const { whereClause, values } = buildWhereClause(filters);
  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'sg.group_name';
  const order =
    String(filters.sortOrder || filters.sort_order || 'asc').toUpperCase() === 'DESC'
      ? 'DESC'
      : 'ASC';

  const result = await pool.query(
    `
      ${SELECT_SUPPLIER_GROUP_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, sg.id ASC
    `,
    values
  );
  return result.rows;
};

export const findSupplierGroupById = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`${SELECT_SUPPLIER_GROUP_BASE} WHERE sg.id = $1`, [id]);
  return result.rows[0] || null;
};

export const existsByCode = async (companyId, groupCode, excludeId = null, client = null) => {
  const db = client || getPool();
  const values = [companyId, groupCode];
  let query = `
    SELECT id FROM supplier_groups
    WHERE company_id = $1 AND UPPER(group_code) = UPPER($2)
  `;
  if (excludeId) {
    query += ` AND id <> $3`;
    values.push(excludeId);
  }
  const result = await db.query(query, values);
  return result.rowCount > 0;
};

export const countSuppliersInGroup = async (groupId, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `SELECT COUNT(*)::INT AS total FROM suppliers WHERE supplier_group_id = $1`,
    [groupId]
  );
  return Number(result.rows[0]?.total || 0);
};

export const getSupplierGroupStats = async (companyId = null, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      SELECT
        COUNT(*)::INT AS total,
        COUNT(*) FILTER (WHERE is_active = TRUE)::INT AS active,
        COUNT(*) FILTER (WHERE is_active = FALSE)::INT AS inactive,
        COALESCE(MAX(default_credit_limit), 0)::NUMERIC(18,2) AS max_credit_limit
      FROM supplier_groups
      WHERE ($1::BIGINT IS NULL OR company_id = $1::BIGINT)
    `,
    [companyId]
  );
  return result.rows[0];
};

export const createSupplierGroup = async (data, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      INSERT INTO supplier_groups (
        company_id, group_code, group_name, description,
        default_credit_limit, default_credit_days, is_active,
        created_by, updated_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $8)
      RETURNING id
    `,
    [
      data.company_id,
      data.group_code,
      data.group_name,
      data.description ?? null,
      data.default_credit_limit ?? 0,
      data.default_credit_days ?? 0,
      data.is_active ?? true,
      data.created_by ?? null,
    ]
  );
  return findSupplierGroupById(result.rows[0].id, db);
};

export const updateSupplierGroup = async (id, data, client = null) => {
  const db = client || getPool();
  const allowedFields = [
    'group_code',
    'group_name',
    'description',
    'default_credit_limit',
    'default_credit_days',
    'is_active',
    'updated_by',
  ];

  const clauses = [];
  const values = [];
  let idx = 1;

  for (const field of allowedFields) {
    if (data[field] !== undefined) {
      clauses.push(`${field} = $${idx++}`);
      values.push(data[field]);
    }
  }

  if (clauses.length === 0) {
    return findSupplierGroupById(id, db);
  }

  clauses.push(`updated_at = NOW()`);
  values.push(id);

  const result = await db.query(
    `UPDATE supplier_groups SET ${clauses.join(', ')} WHERE id = $${idx} RETURNING id`,
    values
  );
  if (result.rowCount === 0) return null;
  return findSupplierGroupById(id, db);
};

export const updateSupplierGroupStatus = async (id, isActive, userId = null, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      UPDATE supplier_groups
      SET is_active = $1, updated_by = $2, updated_at = NOW()
      WHERE id = $3
      RETURNING id
    `,
    [isActive, userId, id]
  );
  if (result.rowCount === 0) return null;
  return findSupplierGroupById(id, db);
};

export const deleteSupplierGroup = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`DELETE FROM supplier_groups WHERE id = $1 RETURNING id`, [id]);
  return result.rowCount > 0;
};

