import { getDatabasePool } from '../../../database/connection.js';
import { PAYMENT_METHOD_SORT_FIELDS } from './paymentMethod.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const VALID_SORT_COLUMNS = {
  [PAYMENT_METHOD_SORT_FIELDS.ID]: 'id',
  [PAYMENT_METHOD_SORT_FIELDS.METHOD_CODE]: 'method_code',
  [PAYMENT_METHOD_SORT_FIELDS.METHOD_NAME]: 'method_name',
  [PAYMENT_METHOD_SORT_FIELDS.METHOD_TYPE]: 'method_type',
  [PAYMENT_METHOD_SORT_FIELDS.DISPLAY_ORDER]: 'display_order',
  [PAYMENT_METHOD_SORT_FIELDS.CREATED_AT]: 'created_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.method_type) {
    conditions.push(`method_type = $${idx++}`);
    values.push(filters.method_type);
  }
  if (filters.is_active !== undefined && filters.is_active !== null) {
    conditions.push(`is_active = $${idx++}`);
    values.push(filters.is_active === true || filters.is_active === 'true');
  }
  if (filters.search && String(filters.search).trim()) {
    const term = `%${String(filters.search).trim()}%`;
    conditions.push(`(method_code ILIKE $${idx} OR method_name ILIKE $${idx})`);
    values.push(term);
    idx++;
  }

  return {
    whereClause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    values,
    nextIdx: idx,
  };
};

export const findPaymentMethods = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(`SELECT COUNT(*)::INT AS total FROM payment_methods ${whereClause}`, values);
  const total = Number(countRes.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'display_order';
  const order = String(filters.sortOrder || filters.sort_order || 'asc').toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

  const res = await pool.query(
    `
      SELECT * FROM payment_methods
      ${whereClause}
      ORDER BY ${sortCol} ${order}, id ASC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: res.rows, total, page, limit };
};

export const findAllPaymentMethods = async (filters = {}) => {
  const pool = getPool();
  const { whereClause, values } = buildWhere(filters);
  const res = await pool.query(
    `SELECT * FROM payment_methods ${whereClause} ORDER BY display_order ASC, id ASC`,
    values
  );
  return res.rows;
};

export const findPaymentMethodById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(`SELECT * FROM payment_methods WHERE id = $1`, [id]);
  return res.rows[0] || null;
};

export const existsByMethodCode = async (companyId, methodCode, excludeId = null, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM payment_methods
      WHERE company_id = $1 AND LOWER(method_code) = LOWER($2)
      ${excludeId ? 'AND id <> $3' : ''}
    `,
    excludeId ? [companyId, methodCode, excludeId] : [companyId, methodCode]
  );
  return res.rowCount > 0;
};

export const createPaymentMethod = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO payment_methods (
        company_id, method_code, method_name, method_type,
        requires_reference, is_active, display_order
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `,
    [
      data.company_id,
      data.method_code,
      data.method_name,
      data.method_type,
      data.requires_reference ?? false,
      data.is_active ?? true,
      data.display_order ?? 0,
    ]
  );
  return res.rows[0];
};

export const updatePaymentMethod = async (id, data, client) => {
  const fields = ['method_code', 'method_name', 'method_type', 'requires_reference', 'is_active', 'display_order'];
  const updates = [];
  const values = [];
  let idx = 1;

  for (const field of fields) {
    if (data[field] !== undefined) {
      updates.push(`${field} = $${idx++}`);
      values.push(data[field]);
    }
  }
  if (updates.length === 0) return findPaymentMethodById(id, client);

  updates.push('updated_at = NOW()');
  values.push(id);
  const res = await client.query(
    `UPDATE payment_methods SET ${updates.join(', ')} WHERE id = $${idx} RETURNING *`,
    values
  );
  return res.rows[0];
};

export const isPaymentMethodReferenced = async (companyId, id, client) => {
  const res = await client.query(
    `
      SELECT (
        EXISTS (SELECT 1 FROM sales_payments WHERE company_id = $1 AND payment_method_id = $2)
        OR EXISTS (SELECT 1 FROM sales_return_refunds WHERE company_id = $1 AND payment_method_id = $2)
      ) AS referenced
    `,
    [companyId, id]
  );
  return Boolean(res.rows[0]?.referenced);
};

export const deletePaymentMethod = async (companyId, id, client) => {
  const res = await client.query(
    `DELETE FROM payment_methods WHERE company_id = $1 AND id = $2 RETURNING id`,
    [companyId, id]
  );
  return res.rowCount > 0;
};
