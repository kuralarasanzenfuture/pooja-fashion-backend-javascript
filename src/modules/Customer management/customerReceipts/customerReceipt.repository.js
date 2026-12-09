import { getDatabasePool } from '../../../database/connection.js';
import { CUSTOMER_RECEIPT_SORT_FIELDS } from './customerReceipt.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const ALLOC_SUM_SUBQUERY = `
  LEFT JOIN (
    SELECT receipt_id, COALESCE(SUM(allocated_amount), 0)::NUMERIC(18,2) AS allocated_amount
    FROM customer_receipt_allocations
    GROUP BY receipt_id
  ) alloc ON alloc.receipt_id = cr.id
`;

const SELECT_RECEIPT_BASE = `
  SELECT
    cr.*,
    c.customer_code,
    c.display_name AS customer_name,
    b.branch_code,
    b.branch_name,
    COALESCE(alloc.allocated_amount, 0)::NUMERIC(18,2) AS allocated_amount
  FROM customer_receipts cr
  JOIN customers c ON cr.company_id = c.company_id AND cr.customer_id = c.id
  LEFT JOIN branches b ON cr.company_id = b.company_id AND cr.branch_id = b.id
  ${ALLOC_SUM_SUBQUERY}
`;

const VALID_SORT_COLUMNS = {
  [CUSTOMER_RECEIPT_SORT_FIELDS.ID]: 'cr.id',
  [CUSTOMER_RECEIPT_SORT_FIELDS.RECEIPT_NO]: 'cr.receipt_no',
  [CUSTOMER_RECEIPT_SORT_FIELDS.RECEIPT_DATE]: 'cr.receipt_date',
  [CUSTOMER_RECEIPT_SORT_FIELDS.AMOUNT]: 'cr.amount',
  [CUSTOMER_RECEIPT_SORT_FIELDS.PAYMENT_METHOD]: 'cr.payment_method',
  [CUSTOMER_RECEIPT_SORT_FIELDS.STATUS]: 'cr.status',
  [CUSTOMER_RECEIPT_SORT_FIELDS.CREATED_AT]: 'cr.created_at',
};

const buildWhereClause = (filters = {}) => {
  const {
    company_id,
    branch_id,
    customer_id,
    payment_method,
    status,
    from_date,
    to_date,
    search,
  } = filters;

  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`cr.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (branch_id !== undefined && branch_id !== null) {
    conditions.push(`cr.branch_id = $${idx++}`);
    values.push(branch_id);
  }
  if (customer_id !== undefined && customer_id !== null) {
    conditions.push(`cr.customer_id = $${idx++}`);
    values.push(customer_id);
  }
  if (payment_method) {
    conditions.push(`cr.payment_method = $${idx++}`);
    values.push(payment_method);
  }
  if (status) {
    conditions.push(`cr.status = $${idx++}`);
    values.push(status);
  }
  if (from_date) {
    conditions.push(`cr.receipt_date >= $${idx++}::TIMESTAMPTZ`);
    values.push(from_date);
  }
  if (to_date) {
    conditions.push(`cr.receipt_date <= $${idx++}::TIMESTAMPTZ`);
    values.push(to_date);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      cr.receipt_no ILIKE $${idx}
      OR COALESCE(cr.reference_no, '') ILIKE $${idx}
      OR COALESCE(cr.cheque_no, '') ILIKE $${idx}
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

export const findCustomerReceipts = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM customer_receipts cr
      JOIN customers c ON cr.company_id = c.company_id AND cr.customer_id = c.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'cr.receipt_date';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_RECEIPT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, cr.id ${order}
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findReceiptsByCustomerId = async (customerId, companyId = null, client = null) => {
  const db = client || getPool();
  const values = [customerId];
  let query = `${SELECT_RECEIPT_BASE} WHERE cr.customer_id = $1`;
  if (companyId !== null && companyId !== undefined) {
    query += ` AND cr.company_id = $2`;
    values.push(companyId);
  }
  query += ` ORDER BY cr.receipt_date DESC, cr.id DESC`;
  const result = await db.query(query, values);
  return result.rows;
};

export const findCustomerReceiptById = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`${SELECT_RECEIPT_BASE} WHERE cr.id = $1`, [id]);
  return result.rows[0] || null;
};

export const lockCustomerReceiptById = async (id, client) => {
  const result = await client.query(`SELECT * FROM customer_receipts WHERE id = $1 FOR UPDATE`, [id]);
  return result.rows[0] || null;
};

export const existsByReceiptNo = async (companyId, receiptNo, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `SELECT id FROM customer_receipts WHERE company_id = $1 AND UPPER(receipt_no) = UPPER($2)`,
    [companyId, receiptNo]
  );
  return result.rowCount > 0;
};

export const getCustomerReceiptStats = async (companyId = null, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      SELECT
        COUNT(*)::INT AS total_receipts,
        COUNT(*) FILTER (WHERE status = 'posted')::INT AS posted_count,
        COUNT(*) FILTER (WHERE status = 'draft')::INT AS draft_count,
        COUNT(*) FILTER (WHERE status = 'cancelled')::INT AS cancelled_count,
        COALESCE(SUM(amount) FILTER (WHERE status = 'posted'), 0)::NUMERIC(18,2) AS total_posted_amount
      FROM customer_receipts
      WHERE ($1::BIGINT IS NULL OR company_id = $1::BIGINT)
    `,
    [companyId]
  );
  return result.rows[0];
};

export const createCustomerReceipt = async (data, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `
      INSERT INTO customer_receipts (
        company_id, branch_id, customer_id,
        receipt_no, receipt_date, amount, payment_method,
        reference_no, bank_name, cheque_no, cheque_date,
        notes, status, created_by, updated_by
      ) VALUES (
        $1, $2, $3,
        $4, COALESCE($5::TIMESTAMPTZ, NOW()), $6, $7,
        $8, $9, $10, $11,
        $12, $13, $14, $14
      )
      RETURNING id
    `,
    [
      data.company_id,
      data.branch_id ?? null,
      data.customer_id,
      data.receipt_no,
      data.receipt_date ?? null,
      data.amount,
      data.payment_method || 'cash',
      data.reference_no ?? null,
      data.bank_name ?? null,
      data.cheque_no ?? null,
      data.cheque_date ?? null,
      data.notes ?? null,
      data.status || 'posted',
      data.created_by ?? null,
    ]
  );
  return findCustomerReceiptById(result.rows[0].id, db);
};

export const markReceiptPosted = async (id, userId = null, client = null) => {
  const db = client || getPool();
  await db.query(
    `
      UPDATE customer_receipts
      SET status = 'posted', updated_by = $1, updated_at = NOW()
      WHERE id = $2
    `,
    [userId, id]
  );
  return findCustomerReceiptById(id, db);
};

export const markReceiptCancelled = async (
  id,
  userId = null,
  cancellationReason = null,
  client = null
) => {
  const db = client || getPool();
  await db.query(
    `
      UPDATE customer_receipts
      SET
        status = 'cancelled',
        cancelled_at = NOW(),
        cancelled_by = $1,
        cancellation_reason = $2,
        updated_by = $1,
        updated_at = NOW()
      WHERE id = $3
    `,
    [userId, cancellationReason, id]
  );
  return findCustomerReceiptById(id, db);
};

export const deleteDraftReceipt = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `DELETE FROM customer_receipts WHERE id = $1 AND status = 'draft' RETURNING id`,
    [id]
  );
  return result.rowCount > 0;
};

