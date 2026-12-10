import { getDatabasePool } from '../../../database/connection.js';
import { PURCHASE_PAYMENT_SORT_FIELDS } from './purchasePayment.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_PAYMENT_BASE = `
  SELECT
    pp.*,
    b.branch_code,
    b.branch_name,
    s.supplier_code,
    s.supplier_name,
    COALESCE(
      (
        SELECT SUM(ppa.allocated_amount)
        FROM purchase_payment_allocations ppa
        WHERE ppa.company_id = pp.company_id AND ppa.purchase_payment_id = pp.id
      ),
      0
    )::NUMERIC(18,2) AS allocated_amount
  FROM purchase_payments pp
  JOIN branches b ON pp.company_id = b.company_id AND pp.branch_id = b.id
  JOIN suppliers s ON pp.company_id = s.company_id AND pp.supplier_id = s.id
`;

const VALID_SORT_COLUMNS = {
  [PURCHASE_PAYMENT_SORT_FIELDS.ID]: 'pp.id',
  [PURCHASE_PAYMENT_SORT_FIELDS.PAYMENT_DATE]: 'pp.payment_date',
  [PURCHASE_PAYMENT_SORT_FIELDS.PAYMENT_NUMBER]: 'pp.payment_number',
  [PURCHASE_PAYMENT_SORT_FIELDS.AMOUNT]: 'pp.amount',
  [PURCHASE_PAYMENT_SORT_FIELDS.STATUS]: 'pp.status',
  [PURCHASE_PAYMENT_SORT_FIELDS.CREATED_AT]: 'pp.created_at',
};

const buildWhereClause = (filters = {}) => {
  const {
    company_id,
    branch_id,
    supplier_id,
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
    conditions.push(`pp.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (branch_id !== undefined && branch_id !== null) {
    conditions.push(`pp.branch_id = $${idx++}`);
    values.push(branch_id);
  }
  if (supplier_id !== undefined && supplier_id !== null) {
    conditions.push(`pp.supplier_id = $${idx++}`);
    values.push(supplier_id);
  }
  if (payment_method) {
    conditions.push(`pp.payment_method = $${idx++}`);
    values.push(payment_method);
  }
  if (status) {
    conditions.push(`pp.status = $${idx++}`);
    values.push(status);
  }
  if (from_date) {
    conditions.push(`pp.payment_date >= $${idx++}::DATE`);
    values.push(from_date);
  }
  if (to_date) {
    conditions.push(`pp.payment_date <= $${idx++}::DATE`);
    values.push(to_date);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      pp.payment_number ILIKE $${idx}
      OR COALESCE(pp.reference_number, '') ILIKE $${idx}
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

export const findPurchasePayments = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM purchase_payments pp
      JOIN suppliers s ON pp.company_id = s.company_id AND pp.supplier_id = s.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'pp.payment_date';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_PAYMENT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, pp.id ${order}
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findPurchasePaymentStats = async (companyId = null, branchId = null) => {
  const pool = getPool();
  const conditions = [];
  const values = [];
  let idx = 1;

  if (companyId !== null && companyId !== undefined) {
    conditions.push(`company_id = $${idx++}`);
    values.push(companyId);
  }
  if (branchId !== null && branchId !== undefined) {
    conditions.push(`branch_id = $${idx++}`);
    values.push(branchId);
  }
  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const res = await pool.query(
    `
      SELECT
        COUNT(*)::INT AS total_payments,
        COUNT(*) FILTER (WHERE status = 'posted')::INT AS posted_payments,
        COUNT(*) FILTER (WHERE status = 'draft')::INT AS draft_payments,
        COUNT(*) FILTER (WHERE status = 'cancelled')::INT AS cancelled_payments,
        COALESCE(SUM(amount) FILTER (WHERE status = 'posted'), 0)::NUMERIC(18,2) AS total_paid_amount
      FROM purchase_payments
      ${whereClause}
    `,
    values
  );
  return res.rows[0] || {};
};

export const findPurchasePaymentById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      ${SELECT_PAYMENT_BASE}
      WHERE pp.id = $1
    `,
    [id]
  );
  return res.rows[0] || null;
};

export const findPurchasePaymentsBySupplierId = async (companyId, supplierId) => {
  const pool = getPool();
  const res = await pool.query(
    `
      ${SELECT_PAYMENT_BASE}
      WHERE pp.company_id = $1 AND pp.supplier_id = $2
      ORDER BY pp.payment_date DESC, pp.id DESC
    `,
    [companyId, supplierId]
  );
  return res.rows;
};

export const lockPurchasePaymentById = async (id, client) => {
  const res = await client.query('SELECT * FROM purchase_payments WHERE id = $1 FOR UPDATE', [id]);
  return res.rows[0] || null;
};

export const existsByPaymentNumber = async (companyId, branchId, paymentNumber, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM purchase_payments
      WHERE company_id = $1 AND branch_id = $2 AND LOWER(payment_number) = LOWER($3)
    `,
    [companyId, branchId, paymentNumber]
  );
  return res.rows.length > 0;
};

export const createPurchasePayment = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO purchase_payments (
        company_id, branch_id, supplier_id, payment_number, payment_date,
        payment_method, amount, reference_number, bank_account_id,
        status, notes, created_by, posted_by, posted_at
      )
      VALUES (
        $1, $2, $3, $4, COALESCE($5::DATE, CURRENT_DATE),
        $6, $7, $8, $9,
        $10, $11, $12, $13, $14::TIMESTAMPTZ
      )
      RETURNING id
    `,
    [
      data.company_id,
      data.branch_id,
      data.supplier_id,
      data.payment_number,
      data.payment_date || null,
      data.payment_method,
      Number(data.amount),
      data.reference_number ?? null,
      data.bank_account_id ?? null,
      data.status,
      data.notes ?? null,
      data.created_by ?? null,
      data.posted_by ?? null,
      data.posted_at ?? null,
    ]
  );
  return res.rows[0].id;
};

export const deleteDraftPayment = async (companyId, paymentId, client) => {
  await client.query('DELETE FROM purchase_payments WHERE company_id = $1 AND id = $2', [
    companyId,
    paymentId,
  ]);
};
