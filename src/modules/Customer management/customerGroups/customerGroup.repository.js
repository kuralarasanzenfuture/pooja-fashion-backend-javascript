import { getDatabasePool } from '../../../database/connection.js';
import { CUSTOMER_GROUP_SORT_FIELDS } from './customerGroup.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) {
    throw new Error('Database pool has not been initialized');
  }
  return pool;
};

const SELECT_CUSTOMER_GROUP_BASE = `
  SELECT
    cg.id,
    cg.company_id,
    comp.company_name,
    comp.company_code,
    cg.group_code,
    cg.group_name,
    cg.description,
    cg.default_credit_limit,
    cg.default_credit_days,
    cg.is_active,
    cg.created_by,
    cg.updated_by,
    cg.created_at,
    cg.updated_at,
    COALESCE(cust_cnt.total_customers, 0)::INT AS customer_count
  FROM customer_groups cg
  JOIN companies comp ON cg.company_id = comp.id
  LEFT JOIN (
    SELECT customer_group_id, COUNT(*) AS total_customers
    FROM customers
    GROUP BY customer_group_id
  ) cust_cnt ON cust_cnt.customer_group_id = cg.id
`;

const VALID_SORT_COLUMNS = {
  [CUSTOMER_GROUP_SORT_FIELDS.ID]: 'cg.id',
  [CUSTOMER_GROUP_SORT_FIELDS.GROUP_CODE]: 'cg.group_code',
  [CUSTOMER_GROUP_SORT_FIELDS.GROUP_NAME]: 'cg.group_name',
  [CUSTOMER_GROUP_SORT_FIELDS.DEFAULT_CREDIT_LIMIT]: 'cg.default_credit_limit',
  [CUSTOMER_GROUP_SORT_FIELDS.DEFAULT_CREDIT_DAYS]: 'cg.default_credit_days',
  [CUSTOMER_GROUP_SORT_FIELDS.IS_ACTIVE]: 'cg.is_active',
  [CUSTOMER_GROUP_SORT_FIELDS.CREATED_AT]: 'cg.created_at',
};

const buildWhereClause = (filters = {}) => {
  const { company_id, is_active, search } = filters;
  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`cg.company_id = $${idx++}`);
    values.push(company_id);
  }

  if (is_active !== undefined && is_active !== null) {
    conditions.push(`cg.is_active = $${idx++}`);
    values.push(is_active);
  }

  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      cg.group_code ILIKE $${idx}
      OR cg.group_name ILIKE $${idx}
      OR COALESCE(cg.description, '') ILIKE $${idx}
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

export const findCustomerGroups = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `SELECT COUNT(*)::INT AS total FROM customer_groups cg ${whereClause}`,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol =
    VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'cg.group_name';
  const order =
    String(filters.sortOrder || filters.sort_order || 'asc').toUpperCase() === 'DESC'
      ? 'DESC'
      : 'ASC';

  const rowsResult = await pool.query(
    `
      ${SELECT_CUSTOMER_GROUP_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, cg.id ASC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findAllCustomerGroups = async (filters = {}) => {
  const pool = getPool();
  const { whereClause, values } = buildWhereClause(filters);
  const sortCol =
    VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'cg.group_name';
  const order =
    String(filters.sortOrder || filters.sort_order || 'asc').toUpperCase() === 'DESC'
      ? 'DESC'
      : 'ASC';

  const result = await pool.query(
    `
      ${SELECT_CUSTOMER_GROUP_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, cg.id ASC
    `,
    values
  );
  return result.rows;
};

export const findCustomerGroupById = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`${SELECT_CUSTOMER_GROUP_BASE} WHERE cg.id = $1`, [id]);
  return result.rows[0] || null;
};

export const findCustomerGroupByCode = async (companyId, groupCode, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `${SELECT_CUSTOMER_GROUP_BASE} WHERE cg.company_id = $1 AND UPPER(cg.group_code) = UPPER($2)`,
    [companyId, groupCode]
  );
  return result.rows[0] || null;
};

export const existsByCode = async (companyId, groupCode, excludeId = null, client = null) => {
  const db = client || getPool();
  const values = [companyId, groupCode];
  let query = `
    SELECT id FROM customer_groups
    WHERE company_id = $1 AND UPPER(group_code) = UPPER($2)
  `;
  if (excludeId) {
    query += ` AND id <> $3`;
    values.push(excludeId);
  }
  const result = await db.query(query, values);
  return result.rowCount > 0;
};

export const countCustomersInGroup = async (groupId, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `SELECT COUNT(*)::INT AS total FROM customers WHERE customer_group_id = $1`,
    [groupId]
  );
  return Number(result.rows[0]?.total || 0);
};

export const getCustomerGroupStats = async (companyId = null, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      SELECT
        COUNT(*)::INT AS total,
        COUNT(*) FILTER (WHERE is_active = TRUE)::INT AS active,
        COUNT(*) FILTER (WHERE is_active = FALSE)::INT AS inactive,
        COALESCE(MAX(default_credit_limit), 0)::NUMERIC(18,2) AS max_credit_limit
      FROM customer_groups
      WHERE ($1::BIGINT IS NULL OR company_id = $1::BIGINT)
    `,
    [companyId]
  );
  return result.rows[0];
};

export const createCustomerGroup = async (data, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      INSERT INTO customer_groups (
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
  return findCustomerGroupById(result.rows[0].id, db);
};

export const updateCustomerGroup = async (id, data, client = null) => {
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
    return findCustomerGroupById(id, db);
  }

  clauses.push(`updated_at = NOW()`);
  values.push(id);

  const result = await db.query(
    `UPDATE customer_groups SET ${clauses.join(', ')} WHERE id = $${idx} RETURNING id`,
    values
  );
  if (result.rowCount === 0) return null;
  return findCustomerGroupById(id, db);
};

export const updateCustomerGroupStatus = async (id, isActive, userId = null, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      UPDATE customer_groups
      SET is_active = $1, updated_by = $2, updated_at = NOW()
      WHERE id = $3
      RETURNING id
    `,
    [isActive, userId, id]
  );
  if (result.rowCount === 0) return null;
  return findCustomerGroupById(id, db);
};

export const deleteCustomerGroup = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`DELETE FROM customer_groups WHERE id = $1 RETURNING id`, [id]);
  return result.rowCount > 0;
};

