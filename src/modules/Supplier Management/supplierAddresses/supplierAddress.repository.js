import { getDatabasePool } from '../../../database/connection.js';
import { SUPPLIER_ADDRESS_SORT_FIELDS } from './supplierAddress.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_SUPPLIER_ADDRESS_BASE = `
  SELECT
    sa.*,
    s.supplier_code,
    s.supplier_name
  FROM supplier_addresses sa
  JOIN suppliers s ON sa.company_id = s.company_id AND sa.supplier_id = s.id
`;

const VALID_SORT_COLUMNS = {
  [SUPPLIER_ADDRESS_SORT_FIELDS.ID]: 'sa.id',
  [SUPPLIER_ADDRESS_SORT_FIELDS.ADDRESS_TYPE]: 'sa.address_type',
  [SUPPLIER_ADDRESS_SORT_FIELDS.CITY]: 'sa.city',
  [SUPPLIER_ADDRESS_SORT_FIELDS.STATE]: 'sa.state',
  [SUPPLIER_ADDRESS_SORT_FIELDS.IS_DEFAULT_BILLING]: 'sa.is_default_billing',
  [SUPPLIER_ADDRESS_SORT_FIELDS.IS_DEFAULT_SHIPPING]: 'sa.is_default_shipping',
  [SUPPLIER_ADDRESS_SORT_FIELDS.CREATED_AT]: 'sa.created_at',
};

const buildWhereClause = (filters = {}) => {
  const { company_id, supplier_id, address_type, is_active, search } = filters;
  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`sa.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (supplier_id !== undefined && supplier_id !== null) {
    conditions.push(`sa.supplier_id = $${idx++}`);
    values.push(supplier_id);
  }
  if (address_type) {
    conditions.push(`sa.address_type = $${idx++}`);
    values.push(address_type);
  }
  if (is_active !== undefined && is_active !== null) {
    conditions.push(`sa.is_active = $${idx++}`);
    values.push(is_active);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      COALESCE(sa.address_name, '') ILIKE $${idx}
      OR sa.address_line1 ILIKE $${idx}
      OR COALESCE(sa.city, '') ILIKE $${idx}
      OR COALESCE(sa.state, '') ILIKE $${idx}
      OR COALESCE(sa.postal_code, '') ILIKE $${idx}
      OR s.supplier_name ILIKE $${idx}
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

export const findSupplierAddresses = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM supplier_addresses sa
      JOIN suppliers s ON sa.company_id = s.company_id AND sa.supplier_id = s.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'sa.id';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_SUPPLIER_ADDRESS_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, sa.id ASC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findAddressesBySupplierId = async (supplierId, companyId = null, client = null) => {
  const db = client || getPool();
  const values = [supplierId];
  let query = `${SELECT_SUPPLIER_ADDRESS_BASE} WHERE sa.supplier_id = $1`;
  if (companyId !== null && companyId !== undefined) {
    query += ` AND sa.company_id = $2`;
    values.push(companyId);
  }
  query += ` ORDER BY sa.is_default_billing DESC, sa.is_default_shipping DESC, sa.id ASC`;
  const result = await db.query(query, values);
  return result.rows;
};

export const findAddressById = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`${SELECT_SUPPLIER_ADDRESS_BASE} WHERE sa.id = $1`, [id]);
  return result.rows[0] || null;
};

export const clearDefaultBilling = async (companyId, supplierId, excludeId = null, client = null) => {
  const db = client || getPool();
  const values = [companyId, supplierId];
  let query = `
    UPDATE supplier_addresses
    SET is_default_billing = FALSE, updated_at = NOW()
    WHERE company_id = $1 AND supplier_id = $2 AND is_default_billing = TRUE
  `;
  if (excludeId) {
    query += ` AND id <> $3`;
    values.push(excludeId);
  }
  await db.query(query, values);
};

export const clearDefaultShipping = async (companyId, supplierId, excludeId = null, client = null) => {
  const db = client || getPool();
  const values = [companyId, supplierId];
  let query = `
    UPDATE supplier_addresses
    SET is_default_shipping = FALSE, updated_at = NOW()
    WHERE company_id = $1 AND supplier_id = $2 AND is_default_shipping = TRUE
  `;
  if (excludeId) {
    query += ` AND id <> $3`;
    values.push(excludeId);
  }
  await db.query(query, values);
};

export const createSupplierAddress = async (data, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      INSERT INTO supplier_addresses (
        company_id, supplier_id, address_type, address_name,
        contact_person, phone, address_line1, address_line2,
        city, district, state, state_code, postal_code, country,
        is_default_billing, is_default_shipping, is_active
      ) VALUES (
        $1, $2, $3, $4,
        $5, $6, $7, $8,
        $9, $10, $11, $12, $13, $14,
        $15, $16, $17
      )
      RETURNING id
    `,
    [
      data.company_id,
      data.supplier_id,
      data.address_type || 'office',
      data.address_name ?? null,
      data.contact_person ?? null,
      data.phone ?? null,
      data.address_line1,
      data.address_line2 ?? null,
      data.city ?? null,
      data.district ?? null,
      data.state ?? null,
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

export const updateSupplierAddress = async (id, data, client = null) => {
  const db = client || getPool();
  const allowedFields = [
    'address_type',
    'address_name',
    'contact_person',
    'phone',
    'address_line1',
    'address_line2',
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
    `UPDATE supplier_addresses SET ${clauses.join(', ')} WHERE id = $${idx} RETURNING id`,
    values
  );
  if (result.rowCount === 0) return null;
  return findAddressById(id, db);
};

export const deleteSupplierAddress = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`DELETE FROM supplier_addresses WHERE id = $1 RETURNING id`, [id]);
  return result.rowCount > 0;
};

