import { getDatabasePool } from '../../../database/connection.js';
import { CUSTOMER_TRANSACTION_SORT_FIELDS } from './customerTransaction.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_TRANSACTION_BASE = `
  SELECT
    ct.*,
    c.customer_code,
    c.display_name AS customer_name,
    b.branch_code,
    b.branch_name
  FROM customer_transactions ct
  JOIN customers c ON ct.company_id = c.company_id AND ct.customer_id = c.id
  LEFT JOIN branches b ON ct.company_id = b.company_id AND ct.branch_id = b.id
`;

const VALID_SORT_COLUMNS = {
  [CUSTOMER_TRANSACTION_SORT_FIELDS.ID]: 'ct.id',
  [CUSTOMER_TRANSACTION_SORT_FIELDS.TRANSACTION_DATE]: 'ct.transaction_date',
  [CUSTOMER_TRANSACTION_SORT_FIELDS.TRANSACTION_NO]: 'ct.transaction_no',
  [CUSTOMER_TRANSACTION_SORT_FIELDS.TRANSACTION_TYPE]: 'ct.transaction_type',
  [CUSTOMER_TRANSACTION_SORT_FIELDS.DEBIT_AMOUNT]: 'ct.debit_amount',
  [CUSTOMER_TRANSACTION_SORT_FIELDS.CREDIT_AMOUNT]: 'ct.credit_amount',
  [CUSTOMER_TRANSACTION_SORT_FIELDS.CREATED_AT]: 'ct.created_at',
};

const buildWhereClause = (filters = {}) => {
  const {
    company_id,
    branch_id,
    customer_id,
    transaction_type,
    from_date,
    to_date,
    search,
  } = filters;

  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`ct.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (branch_id !== undefined && branch_id !== null) {
    conditions.push(`ct.branch_id = $${idx++}`);
    values.push(branch_id);
  }
  if (customer_id !== undefined && customer_id !== null) {
    conditions.push(`ct.customer_id = $${idx++}`);
    values.push(customer_id);
  }
  if (transaction_type) {
    conditions.push(`ct.transaction_type = $${idx++}`);
    values.push(transaction_type);
  }
  if (from_date) {
    conditions.push(`ct.transaction_date >= $${idx++}::TIMESTAMPTZ`);
    values.push(from_date);
  }
  if (to_date) {
    conditions.push(`ct.transaction_date <= $${idx++}::TIMESTAMPTZ`);
    values.push(to_date);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      ct.transaction_no ILIKE $${idx}
      OR COALESCE(ct.reference_no, '') ILIKE $${idx}
      OR COALESCE(ct.description, '') ILIKE $${idx}
      OR c.customer_code ILIKE $${idx}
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

export const findCustomerTransactions = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM customer_transactions ct
      JOIN customers c ON ct.company_id = c.company_id AND ct.customer_id = c.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol =
    VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'ct.transaction_date';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_TRANSACTION_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, ct.id ${order}
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findCustomerTransactionById = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`${SELECT_TRANSACTION_BASE} WHERE ct.id = $1`, [id]);
  return result.rows[0] || null;
};

export const existsByTransactionNo = async (companyId, transactionNo, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `SELECT id FROM customer_transactions WHERE company_id = $1 AND UPPER(transaction_no) = UPPER($2)`,
    [companyId, transactionNo]
  );
  return result.rowCount > 0;
};

export const hasReversalEntry = async (companyId, originalTransactionId, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      SELECT id FROM customer_transactions
      WHERE company_id = $1
        AND reference_type = 'customer_transaction_reversal'
        AND reference_id = $2
    `,
    [companyId, originalTransactionId]
  );
  return result.rowCount > 0;
};

export const createCustomerTransaction = async (data, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      INSERT INTO customer_transactions (
        company_id, branch_id, customer_id,
        transaction_no, transaction_date, transaction_type,
        reference_type, reference_id, reference_no,
        debit_amount, credit_amount, description, created_by
      ) VALUES (
        $1, $2, $3,
        $4, COALESCE($5::TIMESTAMPTZ, NOW()), $6,
        $7, $8, $9,
        $10, $11, $12, $13
      )
      RETURNING id
    `,
    [
      data.company_id,
      data.branch_id ?? null,
      data.customer_id,
      data.transaction_no,
      data.transaction_date ?? null,
      data.transaction_type,
      data.reference_type ?? null,
      data.reference_id ?? null,
      data.reference_no ?? null,
      data.debit_amount ?? 0,
      data.credit_amount ?? 0,
      data.description ?? null,
      data.created_by ?? null,
    ]
  );

  return findCustomerTransactionById(result.rows[0].id, db);
};

export const getCustomerBalanceSummary = async (companyId, customerId, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      SELECT
        c.id,
        c.company_id,
        c.customer_code,
        c.display_name,
        c.customer_type,
        c.phone,
        c.status,
        c.credit_limit,
        c.credit_days,
        cg.group_code,
        cg.group_name,
        COALESCE(SUM(ct.debit_amount), 0)::NUMERIC(18,2) AS total_debit,
        COALESCE(SUM(ct.credit_amount), 0)::NUMERIC(18,2) AS total_credit,
        COALESCE(SUM(ct.debit_amount - ct.credit_amount), 0)::NUMERIC(18,2) AS outstanding_balance,
        COUNT(ct.id)::INT AS transaction_count,
        MAX(ct.transaction_date) AS last_transaction_date
      FROM customers c
      LEFT JOIN customer_groups cg ON c.customer_group_id = cg.id
      LEFT JOIN customer_transactions ct
        ON ct.company_id = c.company_id AND ct.customer_id = c.id
      WHERE c.company_id = $1 AND c.id = $2
      GROUP BY
        c.id, c.company_id, c.customer_code, c.display_name, c.customer_type,
        c.phone, c.status, c.credit_limit, c.credit_days, cg.group_code, cg.group_name
    `,
    [companyId, customerId]
  );
  return result.rows[0] || null;
};

export const getCustomerStatement = async (companyId, customerId, filters = {}, client = null) => {
  const db = client || getPool();
  const { from_date, to_date, transaction_type } = filters;

  // Compute brought-forward opening balance prior to from_date if applicable
  let openingBalance = 0;
  if (from_date) {
    const obRes = await db.query(
      `
        SELECT COALESCE(SUM(debit_amount - credit_amount), 0)::NUMERIC(18,2) AS brought_forward
        FROM customer_transactions
        WHERE company_id = $1 AND customer_id = $2 AND transaction_date < $3::TIMESTAMPTZ
      `,
      [companyId, customerId, from_date]
    );
    openingBalance = Number(obRes.rows[0]?.brought_forward || 0);
  }

  const outerConditions = [`t.company_id = $1`, `t.customer_id = $2`];
  const values = [companyId, customerId];
  let idx = 3;

  if (from_date) {
    outerConditions.push(`t.transaction_date >= $${idx++}::TIMESTAMPTZ`);
    values.push(from_date);
  }
  if (to_date) {
    outerConditions.push(`t.transaction_date <= $${idx++}::TIMESTAMPTZ`);
    values.push(to_date);
  }
  if (transaction_type) {
    outerConditions.push(`t.transaction_type = $${idx++}`);
    values.push(transaction_type);
  }

  const query = `
    WITH full_ledger AS (
      SELECT
        ct.*,
        c.customer_code,
        c.display_name AS customer_name,
        b.branch_code,
        b.branch_name,
        SUM(ct.debit_amount - ct.credit_amount) OVER (
          PARTITION BY ct.company_id, ct.customer_id
          ORDER BY ct.transaction_date ASC, ct.id ASC
          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        )::NUMERIC(18,2) AS running_balance
      FROM customer_transactions ct
      JOIN customers c ON ct.company_id = c.company_id AND ct.customer_id = c.id
      LEFT JOIN branches b ON ct.company_id = b.company_id AND ct.branch_id = b.id
      WHERE ct.company_id = $1 AND ct.customer_id = $2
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

export const findOutstandingCustomers = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { company_id, status = 'active', only_pending = false, search } = filters;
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
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      c.customer_code ILIKE $${idx}
      OR c.display_name ILIKE $${idx}
      OR COALESCE(c.phone, '') ILIKE $${idx}
    )`);
    values.push(term);
    idx++;
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const havingClause = only_pending
    ? `HAVING COALESCE(SUM(ct.debit_amount - ct.credit_amount), 0) > 0`
    : '';

  const baseAggQuery = `
    SELECT
      c.id,
      c.company_id,
      c.customer_code,
      c.display_name,
      c.customer_type,
      c.phone,
      c.status,
      c.credit_limit,
      c.credit_days,
      cg.group_code,
      cg.group_name,
      COALESCE(SUM(ct.debit_amount), 0)::NUMERIC(18,2) AS total_debit,
      COALESCE(SUM(ct.credit_amount), 0)::NUMERIC(18,2) AS total_credit,
      COALESCE(SUM(ct.debit_amount - ct.credit_amount), 0)::NUMERIC(18,2) AS outstanding_balance
    FROM customers c
    LEFT JOIN customer_groups cg ON c.customer_group_id = cg.id
    LEFT JOIN customer_transactions ct
      ON ct.company_id = c.company_id AND ct.customer_id = c.id
    ${whereClause}
    GROUP BY
      c.id, c.company_id, c.customer_code, c.display_name, c.customer_type,
      c.phone, c.status, c.credit_limit, c.credit_days, cg.group_code, cg.group_name
    ${havingClause}
  `;

  const countResult = await pool.query(
    `SELECT COUNT(*)::INT AS total FROM (${baseAggQuery}) agg`,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const rowsResult = await pool.query(
    `${baseAggQuery} ORDER BY outstanding_balance DESC, c.display_name ASC LIMIT $${idx} OFFSET $${idx + 1}`,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

