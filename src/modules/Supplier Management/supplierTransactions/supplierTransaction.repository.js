import { getDatabasePool } from '../../../database/connection.js';
import { SUPPLIER_TRANSACTION_SORT_FIELDS } from './supplierTransaction.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_TRANSACTION_BASE = `
  SELECT
    st.*,
    s.supplier_code,
    s.supplier_name,
    b.branch_code,
    b.branch_name
  FROM supplier_transactions st
  JOIN suppliers s ON st.company_id = s.company_id AND st.supplier_id = s.id
  JOIN branches b ON st.company_id = b.company_id AND st.branch_id = b.id
`;

const VALID_SORT_COLUMNS = {
  [SUPPLIER_TRANSACTION_SORT_FIELDS.ID]: 'st.id',
  [SUPPLIER_TRANSACTION_SORT_FIELDS.TRANSACTION_DATE]: 'st.transaction_date',
  [SUPPLIER_TRANSACTION_SORT_FIELDS.TRANSACTION_NO]: 'st.transaction_no',
  [SUPPLIER_TRANSACTION_SORT_FIELDS.TRANSACTION_TYPE]: 'st.transaction_type',
  [SUPPLIER_TRANSACTION_SORT_FIELDS.DEBIT_AMOUNT]: 'st.debit_amount',
  [SUPPLIER_TRANSACTION_SORT_FIELDS.CREDIT_AMOUNT]: 'st.credit_amount',
  [SUPPLIER_TRANSACTION_SORT_FIELDS.CREATED_AT]: 'st.created_at',
};

const buildWhereClause = (filters = {}) => {
  const {
    company_id,
    branch_id,
    supplier_id,
    transaction_type,
    from_date,
    to_date,
    search,
  } = filters;

  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`st.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (branch_id !== undefined && branch_id !== null) {
    conditions.push(`st.branch_id = $${idx++}`);
    values.push(branch_id);
  }
  if (supplier_id !== undefined && supplier_id !== null) {
    conditions.push(`st.supplier_id = $${idx++}`);
    values.push(supplier_id);
  }
  if (transaction_type) {
    conditions.push(`st.transaction_type = $${idx++}`);
    values.push(transaction_type);
  }
  if (from_date) {
    conditions.push(`st.transaction_date >= $${idx++}::DATE`);
    values.push(from_date);
  }
  if (to_date) {
    conditions.push(`st.transaction_date <= $${idx++}::DATE`);
    values.push(to_date);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      st.transaction_no ILIKE $${idx}
      OR COALESCE(st.reference_no, '') ILIKE $${idx}
      OR COALESCE(st.description, '') ILIKE $${idx}
      OR s.supplier_code ILIKE $${idx}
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

export const findSupplierTransactions = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM supplier_transactions st
      JOIN suppliers s ON st.company_id = s.company_id AND st.supplier_id = s.id
      JOIN branches b ON st.company_id = b.company_id AND st.branch_id = b.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'st.transaction_date';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_TRANSACTION_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, st.id ${order}
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findSupplierTransactionById = async (id, db = null) => {
  const client = db || getPool();
  const result = await client.query(
    `
      ${SELECT_TRANSACTION_BASE}
      WHERE st.id = $1
    `,
    [id]
  );
  return result.rows[0] || null;
};

export const existsByTransactionNo = async (companyId, branchId, transactionNo, db = null) => {
  const client = db || getPool();
  const result = await client.query(
    `
      SELECT id FROM supplier_transactions
      WHERE company_id = $1 AND branch_id = $2 AND LOWER(transaction_no) = LOWER($3)
    `,
    [companyId, branchId, transactionNo]
  );
  return result.rows.length > 0;
};

export const hasReversalEntry = async (companyId, originalTransactionId, db = null) => {
  const client = db || getPool();
  const result = await client.query(
    `
      SELECT id FROM supplier_transactions
      WHERE company_id = $1
        AND reference_type = 'transaction_reversal'
        AND reference_id = $2
    `,
    [companyId, originalTransactionId]
  );
  return result.rows.length > 0;
};

export const createSupplierTransaction = async (data, db = null) => {
  const client = db || getPool();
  const result = await client.query(
    `
      INSERT INTO supplier_transactions (
        company_id,
        branch_id,
        supplier_id,
        transaction_no,
        transaction_date,
        transaction_type,
        reference_type,
        reference_id,
        reference_no,
        debit_amount,
        credit_amount,
        description,
        created_by
      )
      VALUES (
        $1, $2, $3, $4,
        COALESCE($5::DATE, CURRENT_DATE),
        $6, $7, $8, $9, $10, $11, $12, $13
      )
      RETURNING id
    `,
    [
      data.company_id,
      data.branch_id,
      data.supplier_id,
      data.transaction_no,
      data.transaction_date || null,
      data.transaction_type,
      data.reference_type ?? null,
      data.reference_id ?? null,
      data.reference_no ?? null,
      Number(data.debit_amount || 0),
      Number(data.credit_amount || 0),
      data.description ?? null,
      data.created_by ?? null,
    ]
  );

  return findSupplierTransactionById(result.rows[0].id, client);
};

export const getSupplierBalanceSummary = async (companyId, supplierId, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      SELECT
        s.id,
        s.company_id,
        s.supplier_code,
        s.supplier_name,
        s.display_name,
        s.supplier_type,
        s.phone,
        s.status,
        s.credit_limit,
        s.credit_days,
        sg.group_code,
        sg.group_name,
        COALESCE(SUM(st.debit_amount), 0)::NUMERIC(18,2) AS total_debit,
        COALESCE(SUM(st.credit_amount), 0)::NUMERIC(18,2) AS total_credit,
        COALESCE(SUM(st.credit_amount - st.debit_amount), 0)::NUMERIC(18,2) AS outstanding_payable,
        COUNT(st.id)::INT AS transaction_count,
        MAX(st.transaction_date) AS last_transaction_date
      FROM suppliers s
      LEFT JOIN supplier_groups sg
        ON s.company_id = sg.company_id AND s.supplier_group_id = sg.id
      LEFT JOIN supplier_transactions st
        ON st.company_id = s.company_id AND st.supplier_id = s.id
      WHERE s.company_id = $1 AND s.id = $2
      GROUP BY s.id, sg.group_code, sg.group_name
    `,
    [companyId, supplierId]
  );
  return result.rows[0] || null;
};

export const getSupplierStatement = async (companyId, supplierId, filters = {}, client = null) => {
  const db = client || getPool();
  const { from_date, to_date, transaction_type } = filters;

  // Compute brought-forward opening balance prior to from_date if applicable (Credit - Debit = Payable)
  let openingBalance = 0;
  if (from_date) {
    const obRes = await db.query(
      `
        SELECT COALESCE(SUM(credit_amount - debit_amount), 0)::NUMERIC(18,2) AS brought_forward
        FROM supplier_transactions
        WHERE company_id = $1 AND supplier_id = $2 AND transaction_date < $3::DATE
      `,
      [companyId, supplierId, from_date]
    );
    openingBalance = Number(obRes.rows[0]?.brought_forward || 0);
  }

  const outerConditions = [`t.company_id = $1`, `t.supplier_id = $2`];
  const values = [companyId, supplierId];
  let idx = 3;

  if (from_date) {
    outerConditions.push(`t.transaction_date >= $${idx++}::DATE`);
    values.push(from_date);
  }
  if (to_date) {
    outerConditions.push(`t.transaction_date <= $${idx++}::DATE`);
    values.push(to_date);
  }
  if (transaction_type) {
    outerConditions.push(`t.transaction_type = $${idx++}`);
    values.push(transaction_type);
  }

  const query = `
    WITH full_ledger AS (
      SELECT
        st.*,
        s.supplier_code,
        s.supplier_name,
        b.branch_code,
        b.branch_name,
        SUM(st.credit_amount - st.debit_amount) OVER (
          PARTITION BY st.company_id, st.supplier_id
          ORDER BY st.transaction_date ASC, st.id ASC
          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        )::NUMERIC(18,2) AS running_balance
      FROM supplier_transactions st
      JOIN suppliers s ON st.company_id = s.company_id AND st.supplier_id = s.id
      JOIN branches b ON st.company_id = b.company_id AND st.branch_id = b.id
      WHERE st.company_id = $1 AND st.supplier_id = $2
    )
    SELECT *
    FROM full_ledger t
    WHERE ${outerConditions.join(' AND ')}
    ORDER BY t.transaction_date ASC, t.id ASC
  `;

  const result = await db.query(query, values);
  return {
    openingBalance,
    rows: result.rows,
  };
};

export const findOutstandingSuppliers = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { company_id, status = 'active', only_payable = false, search } = filters;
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
  const havingClause = only_payable
    ? `HAVING COALESCE(SUM(st.credit_amount - st.debit_amount), 0) > 0`
    : '';

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM (
        SELECT s.id
        FROM suppliers s
        LEFT JOIN supplier_transactions st
          ON st.company_id = s.company_id AND st.supplier_id = s.id
        ${whereClause}
        GROUP BY s.id
        ${havingClause}
      ) sub
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const rowsResult = await pool.query(
    `
      SELECT
        s.id,
        s.company_id,
        s.supplier_code,
        s.supplier_name,
        s.display_name,
        s.supplier_type,
        s.phone,
        s.status,
        s.credit_limit,
        s.credit_days,
        sg.group_code,
        sg.group_name,
        COALESCE(SUM(st.debit_amount), 0)::NUMERIC(18,2) AS total_debit,
        COALESCE(SUM(st.credit_amount), 0)::NUMERIC(18,2) AS total_credit,
        COALESCE(SUM(st.credit_amount - st.debit_amount), 0)::NUMERIC(18,2) AS outstanding_payable
      FROM suppliers s
      LEFT JOIN supplier_groups sg
        ON s.company_id = sg.company_id AND s.supplier_group_id = sg.id
      LEFT JOIN supplier_transactions st
        ON st.company_id = s.company_id AND st.supplier_id = s.id
      ${whereClause}
      GROUP BY s.id, sg.group_code, sg.group_name
      ${havingClause}
      ORDER BY outstanding_payable DESC, s.supplier_name ASC
      LIMIT $${idx} OFFSET $${idx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

