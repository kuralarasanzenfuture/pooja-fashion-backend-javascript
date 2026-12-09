import { getDatabasePool } from '../../../database/connection.js';
import { CUSTOMER_CONTACT_SORT_FIELDS } from './customerContact.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_CUSTOMER_CONTACT_BASE = `
  SELECT
    cc.*,
    c.customer_code,
    c.display_name AS customer_name
  FROM customer_contacts cc
  JOIN customers c ON cc.company_id = c.company_id AND cc.customer_id = c.id
`;

const VALID_SORT_COLUMNS = {
  [CUSTOMER_CONTACT_SORT_FIELDS.ID]: 'cc.id',
  [CUSTOMER_CONTACT_SORT_FIELDS.CONTACT_NAME]: 'cc.contact_name',
  [CUSTOMER_CONTACT_SORT_FIELDS.DESIGNATION]: 'cc.designation',
  [CUSTOMER_CONTACT_SORT_FIELDS.IS_PRIMARY]: 'cc.is_primary',
  [CUSTOMER_CONTACT_SORT_FIELDS.IS_ACTIVE]: 'cc.is_active',
  [CUSTOMER_CONTACT_SORT_FIELDS.CREATED_AT]: 'cc.created_at',
};

const buildWhereClause = (filters = {}) => {
  const { company_id, customer_id, is_active, search } = filters;
  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`cc.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (customer_id !== undefined && customer_id !== null) {
    conditions.push(`cc.customer_id = $${idx++}`);
    values.push(customer_id);
  }
  if (is_active !== undefined && is_active !== null) {
    conditions.push(`cc.is_active = $${idx++}`);
    values.push(is_active);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      cc.contact_name ILIKE $${idx}
      OR COALESCE(cc.designation, '') ILIKE $${idx}
      OR COALESCE(cc.phone, '') ILIKE $${idx}
      OR COALESCE(cc.email, '') ILIKE $${idx}
      OR c.display_name ILIKE $${idx}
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

export const findCustomerContacts = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM customer_contacts cc
      JOIN customers c ON cc.company_id = c.company_id AND cc.customer_id = c.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'cc.id';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_CUSTOMER_CONTACT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, cc.id ASC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findContactsByCustomerId = async (customerId, companyId = null, client = null) => {
  const db = client || getPool();
  const values = [customerId];
  let query = `${SELECT_CUSTOMER_CONTACT_BASE} WHERE cc.customer_id = $1`;
  if (companyId !== null && companyId !== undefined) {
    query += ` AND cc.company_id = $2`;
    values.push(companyId);
  }
  query += ` ORDER BY cc.is_primary DESC, cc.id ASC`;
  const result = await db.query(query, values);
  return result.rows;
};

export const findContactById = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`${SELECT_CUSTOMER_CONTACT_BASE} WHERE cc.id = $1`, [id]);
  return result.rows[0] || null;
};

export const clearPrimaryContact = async (companyId, customerId, excludeId = null, client = null) => {
  const db = client || getPool();
  const values = [companyId, customerId];
  let query = `
    UPDATE customer_contacts
    SET is_primary = FALSE, updated_at = NOW()
    WHERE company_id = $1 AND customer_id = $2 AND is_primary = TRUE
  `;
  if (excludeId) {
    query += ` AND id <> $3`;
    values.push(excludeId);
  }
  await db.query(query, values);
};

export const createCustomerContact = async (data, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      INSERT INTO customer_contacts (
        company_id, customer_id, contact_name, designation,
        phone, alternate_phone, email, is_primary, is_active
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING id
    `,
    [
      data.company_id,
      data.customer_id,
      data.contact_name,
      data.designation ?? null,
      data.phone ?? null,
      data.alternate_phone ?? null,
      data.email ?? null,
      Boolean(data.is_primary),
      data.is_active ?? true,
    ]
  );
  return findContactById(result.rows[0].id, db);
};

export const updateCustomerContact = async (id, data, client = null) => {
  const db = client || getPool();
  const allowedFields = [
    'contact_name',
    'designation',
    'phone',
    'alternate_phone',
    'email',
    'is_primary',
    'is_active',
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
    return findContactById(id, db);
  }

  clauses.push(`updated_at = NOW()`);
  values.push(id);

  const result = await db.query(
    `UPDATE customer_contacts SET ${clauses.join(', ')} WHERE id = $${idx} RETURNING id`,
    values
  );
  if (result.rowCount === 0) return null;
  return findContactById(id, db);
};

export const deleteCustomerContact = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`DELETE FROM customer_contacts WHERE id = $1 RETURNING id`, [id]);
  return result.rowCount > 0;
};

