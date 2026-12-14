import { getDatabasePool } from '../../../database/connection.js';
import { SALES_RETURN_SORT_FIELDS } from './salesReturn.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BASE = `
  SELECT
    sr.*,
    b.branch_code,
    b.branch_name,
    s.sale_number AS original_sale_number,
    s.invoice_number AS original_invoice_number,
    s.customer_name_snapshot AS original_customer_name,
    c.display_name AS customer_name,
    sl.location_code,
    sl.location_name
  FROM sales_returns sr
  JOIN branches b ON sr.company_id = b.company_id AND sr.branch_id = b.id
  JOIN sales s ON sr.company_id = s.company_id AND sr.original_sale_id = s.id
  JOIN stock_locations sl ON sr.company_id = sl.company_id AND sr.stock_location_id = sl.id
  LEFT JOIN customers c ON sr.company_id = c.company_id AND sr.customer_id = c.id
`;

const VALID_SORT_COLUMNS = {
  [SALES_RETURN_SORT_FIELDS.ID]: 'sr.id',
  [SALES_RETURN_SORT_FIELDS.RETURN_NUMBER]: 'sr.return_number',
  [SALES_RETURN_SORT_FIELDS.RETURN_DATE]: 'sr.return_date',
  [SALES_RETURN_SORT_FIELDS.STATUS]: 'sr.status',
  [SALES_RETURN_SORT_FIELDS.GRAND_TOTAL]: 'sr.grand_total',
  [SALES_RETURN_SORT_FIELDS.CREATED_AT]: 'sr.created_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`sr.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  const branchId = filters.branch_id || filters.branchId;
  if (branchId) {
    conditions.push(`sr.branch_id = $${idx++}`);
    values.push(branchId);
  }
  if (filters.original_sale_id) {
    conditions.push(`sr.original_sale_id = $${idx++}`);
    values.push(filters.original_sale_id);
  }
  if (filters.customer_id) {
    conditions.push(`sr.customer_id = $${idx++}`);
    values.push(filters.customer_id);
  }
  if (filters.settlement_type) {
    conditions.push(`sr.settlement_type = $${idx++}`);
    values.push(filters.settlement_type);
  }
  if (filters.status) {
    conditions.push(`sr.status = $${idx++}`);
    values.push(filters.status);
  }
  if (filters.from_date) {
    conditions.push(`sr.return_date >= $${idx++}::TIMESTAMPTZ`);
    values.push(filters.from_date);
  }
  if (filters.to_date) {
    conditions.push(`sr.return_date <= $${idx++}::TIMESTAMPTZ`);
    values.push(filters.to_date);
  }
  if (filters.search && String(filters.search).trim()) {
    const term = `%${String(filters.search).trim()}%`;
    conditions.push(`(
      sr.return_number ILIKE $${idx}
      OR s.sale_number ILIKE $${idx}
      OR COALESCE(s.invoice_number, '') ILIKE $${idx}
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

export const findSalesReturns = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM sales_returns sr
      JOIN sales s ON sr.company_id = s.company_id AND sr.original_sale_id = s.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'sr.return_date';
  const order = String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const res = await pool.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, sr.id DESC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: res.rows, total, page, limit };
};

export const findSalesReturnsBySaleId = async (companyId, saleId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `${SELECT_BASE} WHERE sr.company_id = $1 AND sr.original_sale_id = $2 ORDER BY sr.id DESC`,
    [companyId, saleId]
  );
  return res.rows;
};

export const findSalesReturnById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(`${SELECT_BASE} WHERE sr.id = $1`, [id]);
  return res.rows[0] || null;
};

export const lockSalesReturnById = async (id, client) => {
  const res = await client.query(`SELECT * FROM sales_returns WHERE id = $1 FOR UPDATE`, [id]);
  return res.rows[0] || null;
};

export const findSalesReturnItems = async (companyId, returnId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `SELECT * FROM sales_return_items WHERE company_id = $1 AND sales_return_id = $2 ORDER BY id ASC`,
    [companyId, returnId]
  );
  return res.rows;
};

export const findSalesReturnRefunds = async (companyId, returnId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT srr.*, pm.method_code, pm.method_name, pm.method_type
      FROM sales_return_refunds srr
      JOIN payment_methods pm ON srr.company_id = pm.company_id AND srr.payment_method_id = pm.id
      WHERE srr.company_id = $1 AND srr.sales_return_id = $2
      ORDER BY srr.refund_date ASC, srr.id ASC
    `,
    [companyId, returnId]
  );
  return res.rows;
};

export const getPostedReturnedQtyForItem = async (companyId, originalSaleItemId, client) => {
  const res = await client.query(
    `
      SELECT COALESCE(SUM(sri.return_quantity), 0)::NUMERIC(18,3) AS returned_qty
      FROM sales_return_items sri
      JOIN sales_returns sr ON sri.company_id = sr.company_id AND sri.sales_return_id = sr.id
      WHERE sri.company_id = $1
        AND sri.original_sale_item_id = $2
        AND sr.status = 'posted'
    `,
    [companyId, originalSaleItemId]
  );
  return Number(res.rows[0]?.returned_qty || 0);
};

export const getSaleSoldVsReturnedSummary = async (companyId, saleId, client) => {
  const soldRes = await client.query(
    `SELECT COALESCE(SUM(quantity), 0)::NUMERIC(18,3) AS total_sold FROM sales_items WHERE company_id = $1 AND sale_id = $2`,
    [companyId, saleId]
  );
  const retRes = await client.query(
    `
      SELECT COALESCE(SUM(sri.return_quantity), 0)::NUMERIC(18,3) AS total_returned
      FROM sales_return_items sri
      JOIN sales_returns sr ON sri.company_id = sr.company_id AND sri.sales_return_id = sr.id
      WHERE sri.company_id = $1 AND sr.original_sale_id = $2 AND sr.status = 'posted'
    `,
    [companyId, saleId]
  );
  return {
    totalSold: Number(soldRes.rows[0]?.total_sold || 0),
    totalReturned: Number(retRes.rows[0]?.total_returned || 0),
  };
};

export const existsByReturnNumber = async (companyId, branchId, returnNumber, excludeId = null, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM sales_returns
      WHERE company_id = $1 AND branch_id = $2 AND LOWER(return_number) = LOWER($3)
      ${excludeId ? 'AND id <> $4' : ''}
    `,
    excludeId ? [companyId, branchId, returnNumber, excludeId] : [companyId, branchId, returnNumber]
  );
  return res.rowCount > 0;
};

export const existsByRefundNumber = async (companyId, refundNumber, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `SELECT id FROM sales_return_refunds WHERE company_id = $1 AND LOWER(refund_number) = LOWER($2)`,
    [companyId, refundNumber]
  );
  return res.rowCount > 0;
};

export const createSalesReturnHeader = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO sales_returns (
        company_id, branch_id, original_sale_id, customer_id, stock_location_id,
        return_number, return_date, return_reason, settlement_type, status,
        subtotal, discount_amount, tax_amount, grand_total, notes, created_by
      )
      VALUES (
        $1, $2, $3, $4, $5,
        $6, COALESCE($7::TIMESTAMPTZ, NOW()), $8, $9, 'draft',
        $10, $11, $12, $13, $14, $15
      )
      RETURNING id
    `,
    [
      data.company_id,
      data.branch_id,
      data.original_sale_id,
      data.customer_id ?? null,
      data.stock_location_id,
      data.return_number,
      data.return_date ?? null,
      data.return_reason,
      data.settlement_type,
      data.subtotal,
      data.discount_amount,
      data.tax_amount,
      data.grand_total,
      data.notes ?? null,
      data.created_by ?? null,
    ]
  );
  return res.rows[0].id;
};

export const updateSalesReturnHeader = async (id, data, client) => {
  const fields = [
    'stock_location_id',
    'return_date',
    'return_reason',
    'settlement_type',
    'status',
    'subtotal',
    'discount_amount',
    'tax_amount',
    'grand_total',
    'notes',
    'posted_by',
    'posted_at',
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
  if (updates.length === 0) return;
  updates.push('updated_at = NOW()');
  values.push(id);
  await client.query(`UPDATE sales_returns SET ${updates.join(', ')} WHERE id = $${idx}`, values);
};

export const replaceSalesReturnItems = async (companyId, returnId, items = [], client) => {
  await client.query(
    `DELETE FROM sales_return_items WHERE company_id = $1 AND sales_return_id = $2`,
    [companyId, returnId]
  );
  const inserted = [];
  for (const item of items) {
    const res = await client.query(
      `
        INSERT INTO sales_return_items (
          company_id, sales_return_id, original_sale_item_id, product_id, variant_id,
          sku_snapshot, product_name_snapshot, return_quantity,
          unit_price, discount_amount, taxable_amount, tax_amount, line_total,
          stock_disposition, remarks
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
        RETURNING *
      `,
      [
        companyId,
        returnId,
        item.original_sale_item_id,
        item.product_id,
        item.variant_id,
        item.sku_snapshot ?? null,
        item.product_name_snapshot ?? null,
        item.return_quantity,
        item.unit_price,
        item.discount_amount,
        item.taxable_amount,
        item.tax_amount,
        item.line_total,
        item.stock_disposition,
        item.remarks ?? null,
      ]
    );
    inserted.push(res.rows[0]);
  }
  return inserted;
};

export const insertSalesReturnRefund = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO sales_return_refunds (
        company_id, branch_id, sales_return_id, payment_method_id,
        refund_number, refund_date, refund_amount, reference_number, status, notes, created_by
      )
      VALUES ($1, $2, $3, $4, $5, COALESCE($6::TIMESTAMPTZ, NOW()), $7, $8, 'posted', $9, $10)
      RETURNING *
    `,
    [
      data.company_id,
      data.branch_id,
      data.sales_return_id,
      data.payment_method_id,
      data.refund_number,
      data.refund_date ?? null,
      data.refund_amount,
      data.reference_number ?? null,
      data.notes ?? null,
      data.created_by ?? null,
    ]
  );
  return res.rows[0];
};

export const getRefundedTotalForReturn = async (companyId, returnId, client) => {
  const res = await client.query(
    `
      SELECT COALESCE(SUM(refund_amount), 0)::NUMERIC(18,2) AS total_refunded
      FROM sales_return_refunds
      WHERE company_id = $1 AND sales_return_id = $2 AND status = 'posted'
    `,
    [companyId, returnId]
  );
  return Number(res.rows[0]?.total_refunded || 0);
};

export const findDispositionStockLocation = async (companyId, branchId, disposition, client) => {
  if (disposition !== 'damaged' && disposition !== 'quarantine') return null;
  const res = await client.query(
    `
      SELECT id, location_name
      FROM stock_locations
      WHERE company_id = $1 AND branch_id = $2 AND location_type = $3 AND is_active = TRUE
      ORDER BY id ASC
      LIMIT 1
    `,
    [companyId, branchId, disposition]
  );
  return res.rows[0] || null;
};

export const getSalesReturnStats = async (companyId = null, branchId = null) => {
  const pool = getPool();
  const conditions = [];
  const values = [];
  let idx = 1;
  if (companyId !== null && companyId !== undefined) {
    conditions.push(`company_id = $${idx++}`);
    values.push(companyId);
  }
  if (branchId) {
    conditions.push(`branch_id = $${idx++}`);
    values.push(branchId);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const res = await pool.query(
    `
      SELECT
        COUNT(*)::INT AS total_returns,
        COUNT(*) FILTER (WHERE status = 'draft')::INT AS draft_count,
        COUNT(*) FILTER (WHERE status = 'posted')::INT AS posted_count,
        COUNT(*) FILTER (WHERE status = 'cancelled')::INT AS cancelled_count,
        COALESCE(SUM(grand_total) FILTER (WHERE status = 'posted'), 0)::NUMERIC(18,2) AS total_returned_amount
      FROM sales_returns
      ${where}
    `,
    values
  );
  return res.rows[0] || {};
};
