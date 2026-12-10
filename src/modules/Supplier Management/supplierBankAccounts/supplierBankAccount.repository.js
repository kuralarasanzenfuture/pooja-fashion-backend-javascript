import { getDatabasePool } from '../../../database/connection.js';
import { SUPPLIER_BANK_SORT_FIELDS } from './supplierBankAccount.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BANK_BASE = `
  SELECT
    sba.*,
    s.supplier_code,
    s.supplier_name
  FROM supplier_bank_accounts sba
  JOIN suppliers s ON sba.company_id = s.company_id AND sba.supplier_id = s.id
`;

const VALID_SORT_COLUMNS = {
  [SUPPLIER_BANK_SORT_FIELDS.ID]: 'sba.id',
  [SUPPLIER_BANK_SORT_FIELDS.BANK_NAME]: 'sba.bank_name',
  [SUPPLIER_BANK_SORT_FIELDS.ACCOUNT_TYPE]: 'sba.account_type',
  [SUPPLIER_BANK_SORT_FIELDS.IS_PRIMARY]: 'sba.is_primary',
  [SUPPLIER_BANK_SORT_FIELDS.IS_ACTIVE]: 'sba.is_active',
  [SUPPLIER_BANK_SORT_FIELDS.CREATED_AT]: 'sba.created_at',
};

const buildWhereClause = (filters = {}) => {
  const { company_id, supplier_id, account_type, is_active, search } = filters;
  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`sba.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (supplier_id !== undefined && supplier_id !== null) {
    conditions.push(`sba.supplier_id = $${idx++}`);
    values.push(supplier_id);
  }
  if (account_type) {
    conditions.push(`sba.account_type = $${idx++}`);
    values.push(account_type);
  }
  if (is_active !== undefined && is_active !== null) {
    conditions.push(`sba.is_active = $${idx++}`);
    values.push(is_active);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      sba.bank_name ILIKE $${idx}
      OR sba.account_holder_name ILIKE $${idx}
      OR sba.account_number ILIKE $${idx}
      OR COALESCE(sba.ifsc_code, '') ILIKE $${idx}
      OR COALESCE(sba.upi_id, '') ILIKE $${idx}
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

export const findSupplierBankAccounts = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM supplier_bank_accounts sba
      JOIN suppliers s ON sba.company_id = s.company_id AND sba.supplier_id = s.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'sba.id';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_BANK_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, sba.id ASC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findBankAccountsBySupplierId = async (supplierId, companyId = null, client = null) => {
  const db = client || getPool();
  const values = [supplierId];
  let query = `${SELECT_BANK_BASE} WHERE sba.supplier_id = $1`;
  if (companyId !== null && companyId !== undefined) {
    query += ` AND sba.company_id = $2`;
    values.push(companyId);
  }
  query += ` ORDER BY sba.is_primary DESC, sba.id ASC`;
  const result = await db.query(query, values);
  return result.rows;
};

export const findBankAccountById = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`${SELECT_BANK_BASE} WHERE sba.id = $1`, [id]);
  return result.rows[0] || null;
};

export const clearPrimaryBank = async (companyId, supplierId, excludeId = null, client = null) => {
  const db = client || getPool();
  const values = [companyId, supplierId];
  let query = `
    UPDATE supplier_bank_accounts
    SET is_primary = FALSE, updated_at = NOW()
    WHERE company_id = $1 AND supplier_id = $2 AND is_primary = TRUE
  `;
  if (excludeId) {
    query += ` AND id <> $3`;
    values.push(excludeId);
  }
  await db.query(query, values);
};

export const createSupplierBankAccount = async (data, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      INSERT INTO supplier_bank_accounts (
        company_id, supplier_id, bank_name, branch_name,
        account_holder_name, account_number, account_type,
        ifsc_code, upi_id, is_primary, is_active
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING id
    `,
    [
      data.company_id,
      data.supplier_id,
      data.bank_name,
      data.branch_name ?? null,
      data.account_holder_name,
      data.account_number,
      data.account_type || 'current',
      data.ifsc_code ?? null,
      data.upi_id ?? null,
      Boolean(data.is_primary),
      data.is_active ?? true,
    ]
  );
  return findBankAccountById(result.rows[0].id, db);
};

export const updateSupplierBankAccount = async (id, data, client = null) => {
  const db = client || getPool();
  const allowedFields = [
    'bank_name',
    'branch_name',
    'account_holder_name',
    'account_number',
    'account_type',
    'ifsc_code',
    'upi_id',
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
    return findBankAccountById(id, db);
  }

  clauses.push(`updated_at = NOW()`);
  values.push(id);

  const result = await db.query(
    `UPDATE supplier_bank_accounts SET ${clauses.join(', ')} WHERE id = $${idx} RETURNING id`,
    values
  );
  if (result.rowCount === 0) return null;
  return findBankAccountById(id, db);
};

export const deleteSupplierBankAccount = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `DELETE FROM supplier_bank_accounts WHERE id = $1 RETURNING id`,
    [id]
  );
  return result.rowCount > 0;
};

