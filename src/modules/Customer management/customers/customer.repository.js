import { getDatabasePool } from '../../../database/connection.js';
import { CUSTOMER_SORT_FIELDS } from './customer.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) {
    throw new Error('Database pool has not been initialized');
  }
  return pool;
};

const LEDGER_AGG_SUBQUERY = `
  LEFT JOIN (
    SELECT
      company_id,
      customer_id,
      COALESCE(SUM(debit_amount), 0)::NUMERIC(18,2) AS total_debit,
      COALESCE(SUM(credit_amount), 0)::NUMERIC(18,2) AS total_credit,
      COALESCE(SUM(debit_amount - credit_amount), 0)::NUMERIC(18,2) AS outstanding_balance
    FROM customer_transactions
    GROUP BY company_id, customer_id
  ) ledger ON ledger.company_id = c.company_id AND ledger.customer_id = c.id
`;

const SELECT_CUSTOMER_BASE = `
  SELECT
    c.id,
    c.company_id,
    comp.company_name,
    comp.company_code,
    c.customer_group_id,
    cg.group_code,
    cg.group_name,
    c.customer_code,
    c.customer_type,
    c.first_name,
    c.last_name,
    c.business_name,
    c.display_name,
    c.phone,
    c.alternate_phone,
    c.email,
    c.gender,
    c.date_of_birth,
    c.anniversary_date,
    c.gst_registration_type,
    c.gstin,
    c.pan_number,
    c.credit_limit,
    c.credit_days,
    c.notes,
    c.status,
    COALESCE(ledger.total_debit, 0)::NUMERIC(18,2) AS total_debit,
    COALESCE(ledger.total_credit, 0)::NUMERIC(18,2) AS total_credit,
    COALESCE(ledger.outstanding_balance, 0)::NUMERIC(18,2) AS outstanding_balance,
    c.created_by,
    c.updated_by,
    c.created_at,
    c.updated_at
  FROM customers c
  JOIN companies comp ON c.company_id = comp.id
  LEFT JOIN customer_groups cg ON c.customer_group_id = cg.id
  ${LEDGER_AGG_SUBQUERY}
`;

const VALID_SORT_COLUMNS = {
  [CUSTOMER_SORT_FIELDS.ID]: 'c.id',
  [CUSTOMER_SORT_FIELDS.CUSTOMER_CODE]: 'c.customer_code',
  [CUSTOMER_SORT_FIELDS.DISPLAY_NAME]: 'c.display_name',
  [CUSTOMER_SORT_FIELDS.CUSTOMER_TYPE]: 'c.customer_type',
  [CUSTOMER_SORT_FIELDS.CREDIT_LIMIT]: 'c.credit_limit',
  [CUSTOMER_SORT_FIELDS.STATUS]: 'c.status',
  [CUSTOMER_SORT_FIELDS.OUTSTANDING_BALANCE]: 'COALESCE(ledger.outstanding_balance, 0)',
  [CUSTOMER_SORT_FIELDS.CREATED_AT]: 'c.created_at',
};

const buildWhereClause = (filters = {}) => {
  const {
    company_id,
    customer_group_id,
    customer_type,
    gst_registration_type,
    status,
    has_outstanding,
    search,
  } = filters;

  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`c.company_id = $${idx++}`);
    values.push(company_id);
  }

  if (customer_group_id !== undefined && customer_group_id !== null) {
    conditions.push(`c.customer_group_id = $${idx++}`);
    values.push(customer_group_id);
  }

  if (customer_type) {
    conditions.push(`c.customer_type = $${idx++}`);
    values.push(customer_type);
  }

  if (gst_registration_type) {
    conditions.push(`c.gst_registration_type = $${idx++}`);
    values.push(gst_registration_type);
  }

  if (status) {
    conditions.push(`c.status = $${idx++}`);
    values.push(status);
  }

  if (has_outstanding === true) {
    conditions.push(`COALESCE(ledger.outstanding_balance, 0) > 0`);
  } else if (has_outstanding === false) {
    conditions.push(`COALESCE(ledger.outstanding_balance, 0) <= 0`);
  }

  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      c.customer_code ILIKE $${idx}
      OR c.display_name ILIKE $${idx}
      OR COALESCE(c.first_name, '') ILIKE $${idx}
      OR COALESCE(c.last_name, '') ILIKE $${idx}
      OR COALESCE(c.business_name, '') ILIKE $${idx}
      OR COALESCE(c.phone, '') ILIKE $${idx}
      OR COALESCE(c.email, '') ILIKE $${idx}
      OR COALESCE(c.gstin, '') ILIKE $${idx}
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

export const findCustomers = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM customers c
      ${LEDGER_AGG_SUBQUERY}
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol =
    VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'c.display_name';
  const order =
    String(filters.sortOrder || filters.sort_order || 'asc').toUpperCase() === 'DESC'
      ? 'DESC'
      : 'ASC';

  const rowsResult = await pool.query(
    `
      ${SELECT_CUSTOMER_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, c.id ASC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findAllCustomers = async (filters = {}) => {
  const pool = getPool();
  const { whereClause, values } = buildWhereClause(filters);
  const sortCol =
    VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'c.display_name';
  const order =
    String(filters.sortOrder || filters.sort_order || 'asc').toUpperCase() === 'DESC'
      ? 'DESC'
      : 'ASC';

  const result = await pool.query(
    `
      ${SELECT_CUSTOMER_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, c.id ASC
    `,
    values
  );
  return result.rows;
};

export const findCustomerById = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`${SELECT_CUSTOMER_BASE} WHERE c.id = $1`, [id]);
  return result.rows[0] || null;
};

export const findCustomerByCode = async (companyId, customerCode, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `${SELECT_CUSTOMER_BASE} WHERE c.company_id = $1 AND UPPER(c.customer_code) = UPPER($2)`,
    [companyId, customerCode]
  );
  return result.rows[0] || null;
};

export const existsByCode = async (companyId, customerCode, excludeId = null, client = null) => {
  const db = client || getPool();
  const values = [companyId, customerCode];
  let query = `
    SELECT id FROM customers
    WHERE company_id = $1 AND UPPER(customer_code) = UPPER($2)
  `;
  if (excludeId) {
    query += ` AND id <> $3`;
    values.push(excludeId);
  }
  const result = await db.query(query, values);
  return result.rowCount > 0;
};

export const findGroupInCompany = async (groupId, companyId, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      SELECT id, company_id, group_code, group_name, default_credit_limit, default_credit_days, is_active
      FROM customer_groups
      WHERE id = $1 AND company_id = $2
    `,
    [groupId, companyId]
  );
  return result.rows[0] || null;
};

export const getCustomerStats = async (companyId = null, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      SELECT
        COUNT(*)::INT AS total,
        COUNT(*) FILTER (WHERE c.status = 'active')::INT AS active,
        COUNT(*) FILTER (WHERE c.status = 'inactive')::INT AS inactive,
        COUNT(*) FILTER (WHERE c.status = 'blocked')::INT AS blocked,
        COUNT(*) FILTER (WHERE c.customer_type = 'individual')::INT AS individual_count,
        COUNT(*) FILTER (WHERE c.customer_type = 'business')::INT AS business_count,
        COALESCE(SUM(COALESCE(ledger.total_debit, 0)), 0)::NUMERIC(18,2) AS total_debit,
        COALESCE(SUM(COALESCE(ledger.total_credit, 0)), 0)::NUMERIC(18,2) AS total_credit,
        COALESCE(SUM(COALESCE(ledger.outstanding_balance, 0)), 0)::NUMERIC(18,2) AS total_outstanding
      FROM customers c
      ${LEDGER_AGG_SUBQUERY}
      WHERE ($1::BIGINT IS NULL OR c.company_id = $1::BIGINT)
    `,
    [companyId]
  );
  return result.rows[0];
};

export const findCustomerOutstandingReport = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { company_id, status = 'active', search, only_pending = false } = filters;
  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`c.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (status) {
    conditions.push(`c.status = $${idx++}`);
    values.push(status);
  }
  if (only_pending) {
    conditions.push(`COALESCE(ledger.outstanding_balance, 0) > 0`);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(c.customer_code ILIKE $${idx} OR c.display_name ILIKE $${idx} OR COALESCE(c.phone, '') ILIKE $${idx})`);
    values.push(term);
    idx++;
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const countRes = await pool.query(
    `SELECT COUNT(*)::INT AS total FROM customers c ${LEDGER_AGG_SUBQUERY} ${whereClause}`,
    values
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const rowsRes = await pool.query(
    `
      ${SELECT_CUSTOMER_BASE}
      ${whereClause}
      ORDER BY COALESCE(ledger.outstanding_balance, 0) DESC, c.display_name ASC
      LIMIT $${idx} OFFSET $${idx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsRes.rows, total, page, limit };
};

export const countCustomerDependencies = async (customerId, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      SELECT
        (SELECT COUNT(*)::INT FROM customer_transactions WHERE customer_id = $1) AS transactions_count,
        (SELECT COUNT(*)::INT FROM customer_receipts WHERE customer_id = $1) AS receipts_count,
        (SELECT COUNT(*)::INT FROM customer_addresses WHERE customer_id = $1) AS addresses_count,
        (SELECT COUNT(*)::INT FROM customer_contacts WHERE customer_id = $1) AS contacts_count,
        (SELECT COUNT(*)::INT FROM customer_documents WHERE customer_id = $1) AS documents_count
    `,
    [customerId]
  );
  return result.rows[0];
};

export const findCustomerRelations = async (customerId, client = null) => {
  const db = client || getPool();
  const [addresses, contacts, documents] = await Promise.all([
    db.query(
      `SELECT * FROM customer_addresses WHERE customer_id = $1 ORDER BY is_default_billing DESC, is_default_shipping DESC, id ASC`,
      [customerId]
    ),
    db.query(
      `SELECT * FROM customer_contacts WHERE customer_id = $1 ORDER BY is_primary DESC, id ASC`,
      [customerId]
    ),
    db.query(
      `SELECT * FROM customer_documents WHERE customer_id = $1 ORDER BY uploaded_at DESC, id DESC`,
      [customerId]
    ),
  ]);

  return {
    addresses: addresses.rows,
    contacts: contacts.rows,
    documents: documents.rows,
  };
};

export const createCustomer = async (data, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      INSERT INTO customers (
        company_id, customer_group_id, customer_code, customer_type,
        first_name, last_name, business_name, display_name,
        phone, alternate_phone, email,
        gender, date_of_birth, anniversary_date,
        gst_registration_type, gstin, pan_number,
        credit_limit, credit_days, notes, status,
        created_by, updated_by
      ) VALUES (
        $1, $2, $3, $4,
        $5, $6, $7, $8,
        $9, $10, $11,
        $12, $13, $14,
        $15, $16, $17,
        $18, $19, $20, $21,
        $22, $22
      )
      RETURNING id
    `,
    [
      data.company_id,
      data.customer_group_id ?? null,
      data.customer_code,
      data.customer_type || 'individual',
      data.first_name ?? null,
      data.last_name ?? null,
      data.business_name ?? null,
      data.display_name,
      data.phone ?? null,
      data.alternate_phone ?? null,
      data.email ?? null,
      data.gender ?? null,
      data.date_of_birth ?? null,
      data.anniversary_date ?? null,
      data.gst_registration_type || 'unregistered',
      data.gstin ?? null,
      data.pan_number ?? null,
      data.credit_limit ?? 0,
      data.credit_days ?? 0,
      data.notes ?? null,
      data.status || 'active',
      data.created_by ?? null,
    ]
  );

  return findCustomerById(result.rows[0].id, db);
};

export const updateCustomer = async (id, data, client = null) => {
  const db = client || getPool();
  const allowedFields = [
    'customer_group_id',
    'customer_code',
    'customer_type',
    'first_name',
    'last_name',
    'business_name',
    'display_name',
    'phone',
    'alternate_phone',
    'email',
    'gender',
    'date_of_birth',
    'anniversary_date',
    'gst_registration_type',
    'gstin',
    'pan_number',
    'credit_limit',
    'credit_days',
    'notes',
    'status',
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
    return findCustomerById(id, db);
  }

  clauses.push(`updated_at = NOW()`);
  values.push(id);

  const result = await db.query(
    `UPDATE customers SET ${clauses.join(', ')} WHERE id = $${idx} RETURNING id`,
    values
  );
  if (result.rowCount === 0) return null;
  return findCustomerById(id, db);
};

export const updateCustomerStatus = async (id, status, userId = null, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      UPDATE customers
      SET status = $1, updated_by = $2, updated_at = NOW()
      WHERE id = $3
      RETURNING id
    `,
    [status, userId, id]
  );
  if (result.rowCount === 0) return null;
  return findCustomerById(id, db);
};

export const deleteCustomer = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`DELETE FROM customers WHERE id = $1 RETURNING id`, [id]);
  return result.rowCount > 0;
};

