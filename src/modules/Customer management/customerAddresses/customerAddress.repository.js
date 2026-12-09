import { getDatabasePool } from '../../../database/connection.js';
import { CUSTOMER_ADDRESS_SORT_FIELDS } from './customerAddress.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_CUSTOMER_ADDRESS_BASE = `
  SELECT
    ca.*,
    c.customer_code,
    c.display_name AS customer_name
  FROM customer_addresses ca
  JOIN customers c ON ca.company_id = c.company_id AND ca.customer_id = c.id
`;

const VALID_SORT_COLUMNS = {
  [CUSTOMER_ADDRESS_SORT_FIELDS.ID]: 'ca.id',
  [CUSTOMER_ADDRESS_SORT_FIELDS.ADDRESS_TYPE]: 'ca.address_type',
  [CUSTOMER_ADDRESS_SORT_FIELDS.CITY]: 'ca.city',
  [CUSTOMER_ADDRESS_SORT_FIELDS.STATE]: 'ca.state',
  [CUSTOMER_ADDRESS_SORT_FIELDS.IS_DEFAULT_BILLING]: 'ca.is_default_billing',
  [CUSTOMER_ADDRESS_SORT_FIELDS.IS_DEFAULT_SHIPPING]: 'ca.is_default_shipping',
  [CUSTOMER_ADDRESS_SORT_FIELDS.CREATED_AT]: 'ca.created_at',
};

const buildWhereClause = (filters = {}) => {
  const { company_id, customer_id, address_type, is_active, search } = filters;
  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`ca.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (customer_id !== undefined && customer_id !== null) {
    conditions.push(`ca.customer_id = $${idx++}`);
    values.push(customer_id);
  }
  if (address_type) {
    conditions.push(`ca.address_type = $${idx++}`);
    values.push(address_type);
  }
  if (is_active !== undefined && is_active !== null) {
    conditions.push(`ca.is_active = $${idx++}`);
    values.push(is_active);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      COALESCE(ca.address_name, '') ILIKE $${idx}
      OR ca.address_line1 ILIKE $${idx}
      OR ca.city ILIKE $${idx}
      OR ca.state ILIKE $${idx}
      OR COALESCE(ca.postal_code, '') ILIKE $${idx}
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

export const findCustomerAddresses = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM customer_addresses ca
      JOIN customers c ON ca.company_id = c.company_id AND ca.customer_id = c.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'ca.id';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_CUSTOMER_ADDRESS_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, ca.id ASC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findAddressesByCustomerId = async (customerId, companyId = null, client = null) => {
  const db = client || getPool();
  const values = [customerId];
  let query = `
    ${SELECT_CUSTOMER_ADDRESS_BASE}
    WHERE ca.customer_id = $1
  `;
  if (companyId !== null && companyId !== undefined) {
    query += ` AND ca.company_id = $2`;
    values.push(companyId);
  }
  query += ` ORDER BY ca.is_default_billing DESC, ca.is_default_shipping DESC, ca.id ASC`;
  const result = await db.query(query, values);
  return result.rows;
};

export const findAddressById = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`${SELECT_CUSTOMER_ADDRESS_BASE} WHERE ca.id = $1`, [id]);
  return result.rows[0] || null;
};

export const clearDefaultBilling = async (companyId, customerId, excludeId = null, client = null) => {
  const db = client || getPool();
  const values = [companyId, customerId];
  let query = `
    UPDATE customer_addresses
    SET is_default_billing = FALSE, updated_at = NOW()
    WHERE company_id = $1 AND customer_id = $2 AND is_default_billing = TRUE
  `;
  if (excludeId) {
    query += ` AND id <> $3`;
    values.push(excludeId);
  }
  await db.query(query, values);
};

export const clearDefaultShipping = async (companyId, customerId, excludeId = null, client = null) => {
  const db = client || getPool();
  const values = [companyId, customerId];
  let query = `
    UPDATE customer_addresses
    SET is_default_shipping = FALSE, updated_at = NOW()
    WHERE company_id = $1 AND customer_id = $2 AND is_default_shipping = TRUE
  `;
  if (excludeId) {
    query += ` AND id <> $3`;
    values.push(excludeId);
  }
  await db.query(query, values);
};

export const createCustomerAddress = async (data, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      INSERT INTO customer_addresses (
        company_id, customer_id, address_type, address_name,
        contact_person, phone, address_line1, address_line2,
        landmark, city, district, state, state_code, postal_code, country,
        is_default_billing, is_default_shipping, is_active
      ) VALUES (
        $1, $2, $3, $4,
        $5, $6, $7, $8,
        $9, $10, $11, $12, $13, $14, $15,
        $16, $17, $18
      )
      RETURNING id
    `,
    [
      data.company_id,
      data.customer_id,
      data.address_type || 'both',
      data.address_name ?? null,
      data.contact_person ?? null,
      data.phone ?? null,
      data.address_line1,
      data.address_line2 ?? null,
      data.landmark ?? null,
      data.city,
      data.district ?? null,
      data.state,
      data.state_code ?? null,
      data.postal_code ?? null,
      data.country || 'India',
      Boolean(data.is_default_billing),
      Boolean(data.is_default_shipping),
      data.is_active ?? true,
    ]
  );
  return findAddressById(result.rows[0].id, db);
};

export const updateCustomerAddress = async (id, data, client = null) => {
  const db = client || getPool();
  const allowedFields = [
    'address_type',
    'address_name',
    'contact_person',
    'phone',
    'address_line1',
    'address_line2',
    'landmark',
    'city',
    'district',
    'state',
    'state_code',
    'postal_code',
    'country',
    'is_default_billing',
    'is_default_shipping',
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
    return findAddressById(id, db);
  }

  clauses.push(`updated_at = NOW()`);
  values.push(id);

  const result = await db.query(
    `UPDATE customer_addresses SET ${clauses.join(', ')} WHERE id = $${idx} RETURNING id`,
    values
  );
  if (result.rowCount === 0) return null;
  return findAddressById(id, db);
};

export const deleteCustomerAddress = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`DELETE FROM customer_addresses WHERE id = $1 RETURNING id`, [id]);
  return result.rowCount > 0;
};

