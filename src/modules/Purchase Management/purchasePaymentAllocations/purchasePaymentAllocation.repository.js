import { getDatabasePool } from '../../../database/connection.js';
import { PURCHASE_PAYMENT_ALLOCATION_SORT_FIELDS } from './purchasePaymentAllocation.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_ALLOCATION_BASE = `
  SELECT
    ppa.*,
    pp.payment_number,
    pp.payment_date,
    pp.status AS payment_status,
    pp.supplier_id,
    s.supplier_code,
    s.supplier_name,
    pi.invoice_number,
    pi.supplier_invoice_number,
    pi.grand_total AS invoice_grand_total
  FROM purchase_payment_allocations ppa
  JOIN purchase_payments pp
    ON ppa.company_id = pp.company_id AND ppa.purchase_payment_id = pp.id
  JOIN purchase_invoices pi
    ON ppa.company_id = pi.company_id AND ppa.purchase_invoice_id = pi.id
  JOIN suppliers s
    ON pp.company_id = s.company_id AND pp.supplier_id = s.id
`;

const VALID_SORT_COLUMNS = {
  [PURCHASE_PAYMENT_ALLOCATION_SORT_FIELDS.ID]: 'ppa.id',
  [PURCHASE_PAYMENT_ALLOCATION_SORT_FIELDS.ALLOCATED_AMOUNT]: 'ppa.allocated_amount',
  [PURCHASE_PAYMENT_ALLOCATION_SORT_FIELDS.CREATED_AT]: 'ppa.created_at',
};

export const findAllocations = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`ppa.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.purchase_payment_id) {
    conditions.push(`ppa.purchase_payment_id = $${idx++}`);
    values.push(filters.purchase_payment_id);
  }
  if (filters.purchase_invoice_id) {
    conditions.push(`ppa.purchase_invoice_id = $${idx++}`);
    values.push(filters.purchase_invoice_id);
  }
  if (filters.supplier_id) {
    conditions.push(`pp.supplier_id = $${idx++}`);
    values.push(filters.supplier_id);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM purchase_payment_allocations ppa
      JOIN purchase_payments pp ON ppa.company_id = pp.company_id AND ppa.purchase_payment_id = pp.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'ppa.created_at';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_ALLOCATION_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, ppa.id DESC
      LIMIT $${idx} OFFSET $${idx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findAllocationById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      ${SELECT_ALLOCATION_BASE}
      WHERE ppa.id = $1
    `,
    [id]
  );
  return res.rows[0] || null;
};

export const findAllocationsByPaymentId = async (companyId, paymentId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      ${SELECT_ALLOCATION_BASE}
      WHERE ppa.company_id = $1 AND ppa.purchase_payment_id = $2
      ORDER BY ppa.id ASC
    `,
    [companyId, paymentId]
  );
  return res.rows;
};

export const findAllocationsByInvoiceId = async (companyId, invoiceId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      ${SELECT_ALLOCATION_BASE}
      WHERE ppa.company_id = $1 AND ppa.purchase_invoice_id = $2
      ORDER BY ppa.id ASC
    `,
    [companyId, invoiceId]
  );
  return res.rows;
};

export const getAllocatedTotalForPayment = async (companyId, paymentId, client) => {
  const res = await client.query(
    `
      SELECT COALESCE(SUM(allocated_amount), 0)::NUMERIC(18,2) AS total_allocated
      FROM purchase_payment_allocations
      WHERE company_id = $1 AND purchase_payment_id = $2
    `,
    [companyId, paymentId]
  );
  return Number(res.rows[0]?.total_allocated || 0);
};

export const createAllocationRow = async ({ company_id, purchase_payment_id, purchase_invoice_id, allocated_amount }, client) => {
  const res = await client.query(
    `
      INSERT INTO purchase_payment_allocations (
        company_id, purchase_payment_id, purchase_invoice_id, allocated_amount
      )
      VALUES ($1, $2, $3, $4)
      RETURNING id
    `,
    [company_id, purchase_payment_id, purchase_invoice_id, Number(allocated_amount)]
  );
  return findAllocationById(res.rows[0].id, client);
};

export const deleteAllocationById = async (id, client) => {
  const res = await client.query(
    'DELETE FROM purchase_payment_allocations WHERE id = $1 RETURNING *',
    [id]
  );
  return res.rows[0] || null;
};
