import { getDatabasePool } from '../../../database/connection.js';
import { EMPLOYEE_BANK_SORT_FIELDS } from './employeeBankAccount.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BASE = `
  SELECT
    eba.*,
    e.employee_code,
    NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), '') AS employee_name
  FROM employee_bank_accounts eba
  JOIN employees e ON e.company_id = eba.company_id AND e.id = eba.employee_id
`;

const VALID_SORT_COLUMNS = {
  [EMPLOYEE_BANK_SORT_FIELDS.ID]: 'eba.id',
  [EMPLOYEE_BANK_SORT_FIELDS.EMPLOYEE_ID]: 'eba.employee_id',
  [EMPLOYEE_BANK_SORT_FIELDS.BANK_NAME]: 'eba.bank_name',
  [EMPLOYEE_BANK_SORT_FIELDS.ACCOUNT_TYPE]: 'eba.account_type',
  [EMPLOYEE_BANK_SORT_FIELDS.IS_PRIMARY]: 'eba.is_primary',
  [EMPLOYEE_BANK_SORT_FIELDS.IS_ACTIVE]: 'eba.is_active',
  [EMPLOYEE_BANK_SORT_FIELDS.CREATED_AT]: 'eba.created_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`eba.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.employee_id) {
    conditions.push(`eba.employee_id = $${idx++}`);
    values.push(filters.employee_id);
  }
  if (filters.account_type) {
    conditions.push(`eba.account_type = $${idx++}`);
    values.push(filters.account_type);
  }
  if (filters.is_primary !== undefined && filters.is_primary !== null) {
    conditions.push(`eba.is_primary = $${idx++}`);
    values.push(filters.is_primary === true || filters.is_primary === 'true');
  }
  if (filters.is_active !== undefined && filters.is_active !== null) {
    conditions.push(`eba.is_active = $${idx++}`);
    values.push(filters.is_active === true || filters.is_active === 'true');
  }
  if (filters.search && String(filters.search).trim()) {
    const term = `%${String(filters.search).trim()}%`;
    conditions.push(`(
      eba.bank_name ILIKE $${idx}
      OR COALESCE(eba.branch_name, '') ILIKE $${idx}
      OR eba.account_holder_name ILIKE $${idx}
      OR COALESCE(eba.account_number_last4, '') ILIKE $${idx}
      OR COALESCE(eba.ifsc_code, '') ILIKE $${idx}
      OR e.employee_code ILIKE $${idx}
      OR e.first_name ILIKE $${idx}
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

export const findBankAccounts = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM employee_bank_accounts eba
      JOIN employees e ON e.company_id = eba.company_id AND e.id = eba.employee_id
      ${whereClause}
    `,
    values
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'eba.id';
  const order =
    String(filters.sortOrder || filters.sort_order || 'asc').toUpperCase() === 'DESC'
      ? 'DESC'
      : 'ASC';

  const res = await pool.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, eba.id ASC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: res.rows, total, page, limit };
};

export const findAllBankAccounts = async (filters = {}) => {
  const pool = getPool();
  const { whereClause, values } = buildWhere(filters);
  const res = await pool.query(
    `${SELECT_BASE} ${whereClause} ORDER BY eba.is_primary DESC, eba.is_active DESC, eba.id ASC`,
    values
  );
  return res.rows;
};

export const findBankAccountsByEmployeeId = async (companyId, employeeId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `${SELECT_BASE} WHERE eba.company_id = $1 AND eba.employee_id = $2 ORDER BY eba.is_primary DESC, eba.is_active DESC, eba.id ASC`,
    [companyId, employeeId]
  );
  return res.rows;
};

export const findBankAccountById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(`${SELECT_BASE} WHERE eba.id = $1`, [id]);
  return res.rows[0] || null;
};

export const clearPrimaryBank = async (companyId, employeeId, excludeId = null, client) => {
  await client.query(
    `
      UPDATE employee_bank_accounts
      SET is_primary = FALSE, updated_at = NOW()
      WHERE company_id = $1 AND employee_id = $2 AND is_primary = TRUE
      ${excludeId ? 'AND id <> $3' : ''}
    `,
    excludeId ? [companyId, employeeId, excludeId] : [companyId, employeeId]
  );
};

export const createBankAccount = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO employee_bank_accounts (
        company_id, employee_id, bank_name, branch_name, account_holder_name,
        account_number_encrypted, account_number_last4, account_type,
        ifsc_code, is_primary, is_active
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING id
    `,
    [
      data.company_id,
      data.employee_id,
      data.bank_name,
      data.branch_name ?? null,
      data.account_holder_name,
      data.account_number_encrypted,
      data.account_number_last4 ?? null,
      data.account_type ?? 'salary',
      data.ifsc_code ?? null,
      Boolean(data.is_primary),
      data.is_active !== false,
    ]
  );
  return findBankAccountById(res.rows[0].id, client);
};

export const updateBankAccount = async (id, data, client) => {
  const fields = [
    'bank_name',
    'branch_name',
    'account_holder_name',
    'account_number_encrypted',
    'account_number_last4',
    'account_type',
    'ifsc_code',
    'is_primary',
    'is_active',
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
  if (updates.length === 0) return findBankAccountById(id, client);

  updates.push('updated_at = NOW()');
  values.push(id);

  await client.query(
    `UPDATE employee_bank_accounts SET ${updates.join(', ')} WHERE id = $${idx}`,
    values
  );
  return findBankAccountById(id, client);
};

export const deleteBankAccount = async (companyId, id, client) => {
  const res = await client.query(
    `DELETE FROM employee_bank_accounts WHERE company_id = $1 AND id = $2 RETURNING id`,
    [companyId, id]
  );
  return res.rowCount > 0;
};
