import { getDatabasePool } from '../../../database/connection.js';
import { SUPPLIER_CONTACT_SORT_FIELDS } from './supplierContact.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_SUPPLIER_CONTACT_BASE = `
  SELECT
    sc.*,
    s.supplier_code,
    s.supplier_name
  FROM supplier_contacts sc
  JOIN suppliers s ON sc.company_id = s.company_id AND sc.supplier_id = s.id
`;

const VALID_SORT_COLUMNS = {
  [SUPPLIER_CONTACT_SORT_FIELDS.ID]: 'sc.id',
  [SUPPLIER_CONTACT_SORT_FIELDS.CONTACT_NAME]: 'sc.contact_name',
  [SUPPLIER_CONTACT_SORT_FIELDS.DESIGNATION]: 'sc.designation',
  [SUPPLIER_CONTACT_SORT_FIELDS.IS_PRIMARY]: 'sc.is_primary',
  [SUPPLIER_CONTACT_SORT_FIELDS.IS_ACTIVE]: 'sc.is_active',
  [SUPPLIER_CONTACT_SORT_FIELDS.CREATED_AT]: 'sc.created_at',
};

const buildWhereClause = (filters = {}) => {
  const { company_id, supplier_id, is_active, search } = filters;
  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`sc.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (supplier_id !== undefined && supplier_id !== null) {
    conditions.push(`sc.supplier_id = $${idx++}`);
    values.push(supplier_id);
  }
  if (is_active !== undefined && is_active !== null) {
    conditions.push(`sc.is_active = $${idx++}`);
    values.push(is_active);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      sc.contact_name ILIKE $${idx}
      OR COALESCE(sc.designation, '') ILIKE $${idx}
      OR COALESCE(sc.phone, '') ILIKE $${idx}
      OR COALESCE(sc.email, '') ILIKE $${idx}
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

export const findSupplierContacts = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM supplier_contacts sc
      JOIN suppliers s ON sc.company_id = s.company_id AND sc.supplier_id = s.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'sc.id';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_SUPPLIER_CONTACT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, sc.id ASC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findContactsBySupplierId = async (supplierId, companyId = null, client = null) => {
  const db = client || getPool();
  const values = [supplierId];
  let query = `${SELECT_SUPPLIER_CONTACT_BASE} WHERE sc.supplier_id = $1`;
  if (companyId !== null && companyId !== undefined) {
    query += ` AND sc.company_id = $2`;
    values.push(companyId);
  }
  query += ` ORDER BY sc.is_primary DESC, sc.id ASC`;
  const result = await db.query(query, values);
  return result.rows;
};

export const findContactById = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`${SELECT_SUPPLIER_CONTACT_BASE} WHERE sc.id = $1`, [id]);
  return result.rows[0] || null;
};

export const clearPrimaryContact = async (companyId, supplierId, excludeId = null, client = null) => {
  const db = client || getPool();
  const values = [companyId, supplierId];
  let query = `
    UPDATE supplier_contacts
    SET is_primary = FALSE, updated_at = NOW()
    WHERE company_id = $1 AND supplier_id = $2 AND is_primary = TRUE
  `;
  if (excludeId) {
    query += ` AND id <> $3`;
    values.push(excludeId);
  }
  await db.query(query, values);
};

export const createSupplierContact = async (data, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      INSERT INTO supplier_contacts (
        company_id, supplier_id, contact_name, designation,
        phone, alternate_phone, email, is_primary, is_active
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING id
    `,
    [
      data.company_id,
      data.supplier_id,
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

export const updateSupplierContact = async (id, data, client = null) => {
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
    `UPDATE supplier_contacts SET ${clauses.join(', ')} WHERE id = $${idx} RETURNING id`,
    values
  );
  if (result.rowCount === 0) return null;
  return findContactById(id, db);
};

export const deleteSupplierContact = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`DELETE FROM supplier_contacts WHERE id = $1 RETURNING id`, [id]);
  return result.rowCount > 0;
};

