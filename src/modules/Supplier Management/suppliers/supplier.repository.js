import { getDatabasePool } from '../../../database/connection.js';
import { SUPPLIER_SORT_FIELDS } from './supplier.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const LEDGER_AGG_SUBQUERY = `
  LEFT JOIN (
    SELECT
      company_id,
      supplier_id,
      COALESCE(SUM(credit_amount), 0)::NUMERIC(18,2) AS total_credit,
      COALESCE(SUM(debit_amount), 0)::NUMERIC(18,2) AS total_debit,
      COALESCE(SUM(credit_amount - debit_amount), 0)::NUMERIC(18,2) AS outstanding_balance
    FROM supplier_transactions
    GROUP BY company_id, supplier_id
  ) ledger ON ledger.company_id = s.company_id AND ledger.supplier_id = s.id
`;

const SELECT_SUPPLIER_BASE = `
  SELECT
    s.*,
    comp.company_name,
    comp.company_code,
    sg.group_code,
    sg.group_name,
    COALESCE(ledger.total_credit, 0)::NUMERIC(18,2) AS total_credit,
    COALESCE(ledger.total_debit, 0)::NUMERIC(18,2) AS total_debit,
    COALESCE(ledger.outstanding_balance, 0)::NUMERIC(18,2) AS outstanding_balance
  FROM suppliers s
  JOIN companies comp ON s.company_id = comp.id
  LEFT JOIN supplier_groups sg ON s.supplier_group_id = sg.id
  ${LEDGER_AGG_SUBQUERY}
`;

const VALID_SORT_COLUMNS = {
  [SUPPLIER_SORT_FIELDS.ID]: 's.id',
  [SUPPLIER_SORT_FIELDS.SUPPLIER_CODE]: 's.supplier_code',
  [SUPPLIER_SORT_FIELDS.SUPPLIER_NAME]: 's.supplier_name',
  [SUPPLIER_SORT_FIELDS.DISPLAY_NAME]: 'COALESCE(s.display_name, s.supplier_name)',
  [SUPPLIER_SORT_FIELDS.SUPPLIER_TYPE]: 's.supplier_type',
  [SUPPLIER_SORT_FIELDS.CREDIT_LIMIT]: 's.credit_limit',
  [SUPPLIER_SORT_FIELDS.STATUS]: 's.status',
  [SUPPLIER_SORT_FIELDS.OUTSTANDING_BALANCE]: 'COALESCE(ledger.outstanding_balance, 0)',
  [SUPPLIER_SORT_FIELDS.CREATED_AT]: 's.created_at',
};

const buildWhereClause = (filters = {}) => {
  const {
    company_id,
    supplier_group_id,
    supplier_type,
    gst_registration_type,
    status,
    has_outstanding,
    search,
  } = filters;

  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`s.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (supplier_group_id !== undefined && supplier_group_id !== null) {
    conditions.push(`s.supplier_group_id = $${idx++}`);
    values.push(supplier_group_id);
  }
  if (supplier_type) {
    conditions.push(`s.supplier_type = $${idx++}`);
    values.push(supplier_type);
  }
  if (gst_registration_type) {
    conditions.push(`s.gst_registration_type = $${idx++}`);
    values.push(gst_registration_type);
  }
  if (status) {
    conditions.push(`s.status = $${idx++}`);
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
      s.supplier_code ILIKE $${idx}
      OR s.supplier_name ILIKE $${idx}
      OR COALESCE(s.display_name, '') ILIKE $${idx}
      OR COALESCE(s.contact_person, '') ILIKE $${idx}
      OR COALESCE(s.phone, '') ILIKE $${idx}
      OR COALESCE(s.email, '') ILIKE $${idx}
      OR COALESCE(s.gstin, '') ILIKE $${idx}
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

export const findSuppliers = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `SELECT COUNT(*)::INT AS total FROM suppliers s ${LEDGER_AGG_SUBQUERY} ${whereClause}`,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 's.supplier_name';
  const order =
    String(filters.sortOrder || filters.sort_order || 'asc').toUpperCase() === 'DESC'
      ? 'DESC'
      : 'ASC';

  const rowsResult = await pool.query(
    `
      ${SELECT_SUPPLIER_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, s.id ASC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findAllSuppliers = async (filters = {}) => {
  const pool = getPool();
  const { whereClause, values } = buildWhereClause(filters);
  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 's.supplier_name';
  const order =
    String(filters.sortOrder || filters.sort_order || 'asc').toUpperCase() === 'DESC'
      ? 'DESC'
      : 'ASC';

  const result = await pool.query(
    `
      ${SELECT_SUPPLIER_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, s.id ASC
    `,
    values
  );
  return result.rows;
};

export const findSupplierById = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`${SELECT_SUPPLIER_BASE} WHERE s.id = $1`, [id]);
  return result.rows[0] || null;
};

export const findSupplierByCode = async (companyId, supplierCode, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `${SELECT_SUPPLIER_BASE} WHERE s.company_id = $1 AND UPPER(s.supplier_code) = UPPER($2)`,
    [companyId, supplierCode]
  );
  return result.rows[0] || null;
};

export const existsByCode = async (companyId, supplierCode, excludeId = null, client = null) => {
  const db = client || getPool();
  const values = [companyId, supplierCode];
  let query = `
    SELECT id FROM suppliers
    WHERE company_id = $1 AND UPPER(supplier_code) = UPPER($2)
  `;
  if (excludeId) {
    query += ` AND id <> $3`;
    values.push(excludeId);
  }
  const result = await db.query(query, values);
  return result.rowCount > 0;
};

export const existsByGstin = async (companyId, gstin, excludeId = null, client = null) => {
  if (!gstin) return false;
  const db = client || getPool();
  const values = [companyId, gstin];
  let query = `
    SELECT id FROM suppliers
    WHERE company_id = $1 AND UPPER(gstin) = UPPER($2) AND gstin IS NOT NULL AND gstin <> ''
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
      FROM supplier_groups
      WHERE id = $1 AND company_id = $2
    `,
    [groupId, companyId]
  );
  return result.rows[0] || null;
};

export const getSupplierStats = async (companyId = null, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      SELECT
        COUNT(*)::INT AS total,
        COUNT(*) FILTER (WHERE s.status = 'active')::INT AS active,
        COUNT(*) FILTER (WHERE s.status = 'inactive')::INT AS inactive,
        COUNT(*) FILTER (WHERE s.status = 'blocked')::INT AS blocked,
        COUNT(*) FILTER (WHERE s.supplier_type = 'individual')::INT AS individual_count,
        COUNT(*) FILTER (WHERE s.supplier_type = 'business')::INT AS business_count,
        COALESCE(SUM(COALESCE(ledger.total_credit, 0)), 0)::NUMERIC(18,2) AS total_credit,
        COALESCE(SUM(COALESCE(ledger.total_debit, 0)), 0)::NUMERIC(18,2) AS total_debit,
        COALESCE(SUM(COALESCE(ledger.outstanding_balance, 0)), 0)::NUMERIC(18,2) AS total_payable
      FROM suppliers s
      ${LEDGER_AGG_SUBQUERY}
      WHERE ($1::BIGINT IS NULL OR s.company_id = $1::BIGINT)
    `,
    [companyId]
  );
  return result.rows[0];
};

export const findSupplierOutstandingReport = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { company_id, status = 'active', search, only_pending = false } = filters;
  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`s.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (status) {
    conditions.push(`s.status = $${idx++}`);
    values.push(status);
  }
  if (only_pending === true || only_pending === 'true') {
    conditions.push(`COALESCE(ledger.outstanding_balance, 0) > 0`);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      s.supplier_code ILIKE $${idx}
      OR s.supplier_name ILIKE $${idx}
      OR COALESCE(s.display_name, '') ILIKE $${idx}
      OR COALESCE(s.phone, '') ILIKE $${idx}
    )`);
    values.push(term);
    idx++;
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const countRes = await pool.query(
    `SELECT COUNT(*)::INT AS total FROM suppliers s ${LEDGER_AGG_SUBQUERY} ${whereClause}`,
    values
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const rowsRes = await pool.query(
    `
      ${SELECT_SUPPLIER_BASE}
      ${whereClause}
      ORDER BY COALESCE(ledger.outstanding_balance, 0) DESC, s.supplier_name ASC
      LIMIT $${idx} OFFSET $${idx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsRes.rows, total, page, limit };
};

export const countSupplierDependencies = async (supplierId, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      SELECT
        (SELECT COUNT(*)::INT FROM supplier_transactions WHERE supplier_id = $1) AS transactions_count,
        (SELECT COUNT(*)::INT FROM supplier_addresses WHERE supplier_id = $1) AS addresses_count,
        (SELECT COUNT(*)::INT FROM supplier_contacts WHERE supplier_id = $1) AS contacts_count,
        (SELECT COUNT(*)::INT FROM supplier_bank_accounts WHERE supplier_id = $1) AS bank_accounts_count,
        (SELECT COUNT(*)::INT FROM supplier_documents WHERE supplier_id = $1) AS documents_count
    `,
    [supplierId]
  );
  return result.rows[0];
};

export const findSupplierRelations = async (supplierId, client = null) => {
  const db = client || getPool();
  const [addresses, contacts, bankAccounts, documents] = await Promise.all([
    db.query(
      `SELECT * FROM supplier_addresses WHERE supplier_id = $1 ORDER BY is_default_billing DESC, is_default_shipping DESC, id ASC`,
      [supplierId]
    ),
    db.query(
      `SELECT * FROM supplier_contacts WHERE supplier_id = $1 ORDER BY is_primary DESC, id ASC`,
      [supplierId]
    ),
    db.query(
      `SELECT * FROM supplier_bank_accounts WHERE supplier_id = $1 ORDER BY is_primary DESC, id ASC`,
      [supplierId]
    ),
    db.query(
      `SELECT * FROM supplier_documents WHERE supplier_id = $1 ORDER BY uploaded_at DESC, id DESC`,
      [supplierId]
    ),
  ]);

  return {
    addresses: addresses.rows,
    contacts: contacts.rows,
    bank_accounts: bankAccounts.rows,
    documents: documents.rows,
  };
};

export const createSupplier = async (data, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      INSERT INTO suppliers (
        company_id, supplier_group_id, supplier_code, supplier_type,
        supplier_name, display_name, contact_person,
        phone, alternate_phone, email, website,
        gst_registration_type, gstin, pan_number,
        credit_limit, credit_days, opening_balance, opening_balance_type,
        notes, status, created_by, updated_by
      ) VALUES (
        $1, $2, $3, $4,
        $5, $6, $7,
        $8, $9, $10, $11,
        $12, $13, $14,
        $15, $16, $17, $18,
        $19, $20, $21, $21
      )
      RETURNING id
    `,
    [
      data.company_id,
      data.supplier_group_id ?? null,
      data.supplier_code,
      data.supplier_type || 'business',
      data.supplier_name,
      data.display_name ?? null,
      data.contact_person ?? null,
      data.phone ?? null,
      data.alternate_phone ?? null,
      data.email ?? null,
      data.website ?? null,
      data.gst_registration_type || 'unregistered',
      data.gstin ?? null,
      data.pan_number ?? null,
      data.credit_limit ?? 0,
      data.credit_days ?? 0,
      data.opening_balance ?? 0,
      data.opening_balance_type || 'payable',
      data.notes ?? null,
      data.status || 'active',
      data.created_by ?? null,
    ]
  );

  return findSupplierById(result.rows[0].id, db);
};

export const updateSupplier = async (id, data, client = null) => {
  const db = client || getPool();
  const allowedFields = [
    'supplier_group_id',
    'supplier_code',
    'supplier_type',
    'supplier_name',
    'display_name',
    'contact_person',
    'phone',
    'alternate_phone',
    'email',
    'website',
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
    return findSupplierById(id, db);
  }

  clauses.push(`updated_at = NOW()`);
  values.push(id);

  const result = await db.query(
    `UPDATE suppliers SET ${clauses.join(', ')} WHERE id = $${idx} RETURNING id`,
    values
  );
  if (result.rowCount === 0) return null;
  return findSupplierById(id, db);
};

export const updateSupplierStatus = async (id, status, userId = null, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      UPDATE suppliers
      SET status = $1, updated_by = $2, updated_at = NOW()
      WHERE id = $3
      RETURNING id
    `,
    [status, userId, id]
  );
  if (result.rowCount === 0) return null;
  return findSupplierById(id, db);
};

export const deleteSupplier = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`DELETE FROM suppliers WHERE id = $1 RETURNING id`, [id]);
  return result.rowCount > 0;
};

