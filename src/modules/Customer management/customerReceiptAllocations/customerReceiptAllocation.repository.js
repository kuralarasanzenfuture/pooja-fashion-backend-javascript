import { getDatabasePool } from '../../../database/connection.js';
import { CUSTOMER_RECEIPT_ALLOCATION_SORT_FIELDS } from './customerReceiptAllocation.types.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_ALLOCATION_BASE = `
  SELECT
    cra.*,
    c.customer_code,
    c.display_name AS customer_name,
    cr.receipt_no,
    cr.amount AS receipt_amount,
    cr.status AS receipt_status
  FROM customer_receipt_allocations cra
  JOIN customer_receipts cr
    ON cra.company_id = cr.company_id
    AND cra.customer_id = cr.customer_id
    AND cra.receipt_id = cr.id
  JOIN customers c
    ON cra.company_id = c.company_id
    AND cra.customer_id = c.id
`;

const VALID_SORT_COLUMNS = {
  [CUSTOMER_RECEIPT_ALLOCATION_SORT_FIELDS.ID]: 'cra.id',
  [CUSTOMER_RECEIPT_ALLOCATION_SORT_FIELDS.RECEIPT_ID]: 'cra.receipt_id',
  [CUSTOMER_RECEIPT_ALLOCATION_SORT_FIELDS.SALES_ID]: 'cra.sales_id',
  [CUSTOMER_RECEIPT_ALLOCATION_SORT_FIELDS.ALLOCATED_AMOUNT]: 'cra.allocated_amount',
  [CUSTOMER_RECEIPT_ALLOCATION_SORT_FIELDS.ALLOCATED_AT]: 'cra.allocated_at',
};

const buildWhereClause = (filters = {}) => {
  const { company_id, customer_id, receipt_id, sales_id } = filters;
  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`cra.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (customer_id !== undefined && customer_id !== null) {
    conditions.push(`cra.customer_id = $${idx++}`);
    values.push(customer_id);
  }
  if (receipt_id !== undefined && receipt_id !== null) {
    conditions.push(`cra.receipt_id = $${idx++}`);
    values.push(receipt_id);
  }
  if (sales_id !== undefined && sales_id !== null) {
    conditions.push(`cra.sales_id = $${idx++}`);
    values.push(sales_id);
  }

  return {
    whereClause: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '',
    values,
    nextIdx: idx,
  };
};

export const findAllocations = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `SELECT COUNT(*)::INT AS total FROM customer_receipt_allocations cra ${whereClause}`,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol =
    VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'cra.allocated_at';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_ALLOCATION_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, cra.id DESC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findAllocationById = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(`${SELECT_ALLOCATION_BASE} WHERE cra.id = $1`, [id]);
  return result.rows[0] || null;
};

export const findAllocationsByReceiptId = async (receiptId, companyId = null, client = null) => {
  const db = client || getPool();
  const values = [receiptId];
  let query = `${SELECT_ALLOCATION_BASE} WHERE cra.receipt_id = $1`;
  if (companyId !== null && companyId !== undefined) {
    query += ` AND cra.company_id = $2`;
    values.push(companyId);
  }
  query += ` ORDER BY cra.id ASC`;
  const result = await db.query(query, values);
  return result.rows;
};

export const findAllocationsBySalesId = async (salesId, companyId = null, client = null) => {
  const db = client || getPool();
  const values = [salesId];
  let query = `${SELECT_ALLOCATION_BASE} WHERE cra.sales_id = $1`;
  if (companyId !== null && companyId !== undefined) {
    query += ` AND cra.company_id = $2`;
    values.push(companyId);
  }
  query += ` ORDER BY cra.allocated_at ASC, cra.id ASC`;
  const result = await db.query(query, values);
  return result.rows;
};

export const getTotalAllocatedForReceipt = async (receiptId, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `SELECT COALESCE(SUM(allocated_amount), 0)::NUMERIC(18,2) AS total_allocated FROM customer_receipt_allocations WHERE receipt_id = $1`,
    [receiptId]
  );
  return Number(result.rows[0]?.total_allocated || 0);
};

export const existsReceiptSalesPair = async (receiptId, salesId, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `SELECT id FROM customer_receipt_allocations WHERE receipt_id = $1 AND sales_id = $2`,
    [receiptId, salesId]
  );
  return result.rowCount > 0;
};

/**
 * Dynamically locks & validates against future `sales` table when it exists in PostgreSQL.
 */
export const validateSalesInvoiceIfPresent = async (
  client,
  companyId,
  customerId,
  salesId,
  requestedAmount
) => {
  const regRes = await client.query(`SELECT to_regclass('public.sales') AS sales_reg`);
  if (!regRes.rows[0]?.sales_reg) {
    return;
  }

  const saleRes = await client.query(
    `SELECT * FROM sales WHERE company_id = $1 AND id = $2 FOR UPDATE`,
    [companyId, salesId]
  );
  if (saleRes.rowCount === 0) {
    throw new BadRequestError(`Sales invoice with ID ${salesId} not found in company ${companyId}`);
  }

  const sale = saleRes.rows[0];
  if (Number(sale.customer_id) !== Number(customerId)) {
    throw new BadRequestError(
      `Sales invoice ${salesId} belongs to another customer and cannot be allocated from this receipt`
    );
  }

  const netTotal = Number(
    sale.net_amount ?? sale.grand_total ?? sale.total_amount ?? Number.POSITIVE_INFINITY
  );
  const directPaid = Number(sale.paid_amount ?? 0);

  if (Number.isFinite(netTotal)) {
    const existingAllocsRes = await client.query(
      `SELECT COALESCE(SUM(allocated_amount), 0)::NUMERIC(18,2) AS allocated FROM customer_receipt_allocations WHERE company_id = $1 AND sales_id = $2`,
      [companyId, salesId]
    );
    const alreadyAllocated = Number(existingAllocsRes.rows[0]?.allocated || 0);
    const remainingDue = Math.max(0, netTotal - directPaid - alreadyAllocated);
    if (Number(requestedAmount) > remainingDue + 0.0001) {
      throw new BadRequestError(
        `Allocated amount (${requestedAmount}) exceeds remaining due (${remainingDue.toFixed(2)}) for sales invoice ${salesId}`
      );
    }
  }
};

export const insertAllocation = async (data, client) => {
  const dup = await existsReceiptSalesPair(data.receipt_id, data.sales_id, client);
  if (dup) {
    throw new ConflictError(
      `Receipt #${data.receipt_id} already has an allocation for sales invoice #${data.sales_id}`
    );
  }

  const result = await client.query(
    `
      INSERT INTO customer_receipt_allocations (
        company_id, customer_id, receipt_id, sales_id, allocated_amount, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id
    `,
    [
      data.company_id,
      data.customer_id,
      data.receipt_id,
      data.sales_id,
      data.allocated_amount,
      data.created_by ?? null,
    ]
  );

  return findAllocationById(result.rows[0].id, client);
};

export const deleteAllocationsByReceiptId = async (receiptId, client) => {
  const result = await client.query(
    `DELETE FROM customer_receipt_allocations WHERE receipt_id = $1 RETURNING id`,
    [receiptId]
  );
  return result.rowCount;
};

export const deleteAllocationById = async (id, client = null) => {
  const db = client || getPool();
  const result = await db.query(
    `DELETE FROM customer_receipt_allocations WHERE id = $1 RETURNING id`,
    [id]
  );
  return result.rowCount > 0;
};

