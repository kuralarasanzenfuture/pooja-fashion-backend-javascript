import { getDatabasePool } from '../../../database/connection.js';
import { SALES_EXCHANGE_SORT_FIELDS } from './salesExchange.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BASE = `
  SELECT
    se.*,
    b.branch_code,
    b.branch_name,
    sr.return_number,
    sr.original_sale_id,
    sr.customer_id,
    os.sale_number AS original_sale_number,
    rs.sale_number AS replacement_sale_number,
    rs.invoice_number AS replacement_invoice_number,
    COALESCE(c.display_name, os.customer_name_snapshot) AS customer_name
  FROM sales_exchanges se
  JOIN branches b ON se.company_id = b.company_id AND se.branch_id = b.id
  JOIN sales_returns sr ON se.company_id = sr.company_id AND se.sales_return_id = sr.id
  JOIN sales os ON sr.company_id = os.company_id AND sr.original_sale_id = os.id
  LEFT JOIN sales rs ON se.company_id = rs.company_id AND se.replacement_sale_id = rs.id
  LEFT JOIN customers c ON sr.company_id = c.company_id AND sr.customer_id = c.id
`;

const VALID_SORT_COLUMNS = {
  [SALES_EXCHANGE_SORT_FIELDS.ID]: 'se.id',
  [SALES_EXCHANGE_SORT_FIELDS.EXCHANGE_NUMBER]: 'se.exchange_number',
  [SALES_EXCHANGE_SORT_FIELDS.EXCHANGE_DATE]: 'se.exchange_date',
  [SALES_EXCHANGE_SORT_FIELDS.STATUS]: 'se.status',
  [SALES_EXCHANGE_SORT_FIELDS.RETURNED_AMOUNT]: 'se.returned_amount',
  [SALES_EXCHANGE_SORT_FIELDS.REPLACEMENT_AMOUNT]: 'se.replacement_amount',
  [SALES_EXCHANGE_SORT_FIELDS.CREATED_AT]: 'se.created_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`se.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  const branchId = filters.branch_id || filters.branchId;
  if (branchId) {
    conditions.push(`se.branch_id = $${idx++}`);
    values.push(branchId);
  }
  if (filters.sales_return_id) {
    conditions.push(`se.sales_return_id = $${idx++}`);
    values.push(filters.sales_return_id);
  }
  if (filters.replacement_sale_id) {
    conditions.push(`se.replacement_sale_id = $${idx++}`);
    values.push(filters.replacement_sale_id);
  }
  if (filters.status) {
    conditions.push(`se.status = $${idx++}`);
    values.push(filters.status);
  }
  if (filters.from_date) {
    conditions.push(`se.exchange_date >= $${idx++}::TIMESTAMPTZ`);
    values.push(filters.from_date);
  }
  if (filters.to_date) {
    conditions.push(`se.exchange_date <= $${idx++}::TIMESTAMPTZ`);
    values.push(filters.to_date);
  }
  if (filters.search && String(filters.search).trim()) {
    const term = `%${String(filters.search).trim()}%`;
    conditions.push(`(
      se.exchange_number ILIKE $${idx}
      OR sr.return_number ILIKE $${idx}
      OR COALESCE(rs.sale_number, '') ILIKE $${idx}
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

export const findSalesExchanges = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM sales_exchanges se
      JOIN sales_returns sr ON se.company_id = sr.company_id AND se.sales_return_id = sr.id
      LEFT JOIN sales rs ON se.company_id = rs.company_id AND se.replacement_sale_id = rs.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countRes.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'se.exchange_date';
  const order = String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const res = await pool.query(
    `
      ${SELECT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, se.id DESC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: res.rows, total, page, limit };
};

export const findSalesExchangeById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(`${SELECT_BASE} WHERE se.id = $1`, [id]);
  return res.rows[0] || null;
};

export const lockSalesExchangeById = async (id, client) => {
  const res = await client.query(`SELECT * FROM sales_exchanges WHERE id = $1 FOR UPDATE`, [id]);
  return res.rows[0] || null;
};

export const findSalesExchangeItems = async (companyId, exchangeId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT
        sei.*,
        sri.product_name_snapshot AS returned_product_name,
        si.product_name_snapshot AS replacement_product_name
      FROM sales_exchange_items sei
      JOIN sales_return_items sri ON sei.company_id = sri.company_id AND sei.sales_return_item_id = sri.id
      LEFT JOIN sales_items si ON sei.company_id = si.company_id AND sei.replacement_sale_item_id = si.id
      WHERE sei.company_id = $1 AND sei.sales_exchange_id = $2
      ORDER BY sei.id ASC
    `,
    [companyId, exchangeId]
  );
  return res.rows;
};

export const existsByExchangeNumber = async (
  companyId,
  branchId,
  exchangeNumber,
  excludeId = null,
  db = null
) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM sales_exchanges
      WHERE company_id = $1 AND branch_id = $2 AND LOWER(exchange_number) = LOWER($3)
      ${excludeId ? 'AND id <> $4' : ''}
    `,
    excludeId ? [companyId, branchId, exchangeNumber, excludeId] : [companyId, branchId, exchangeNumber]
  );
  return res.rowCount > 0;
};

export const createSalesExchangeHeader = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO sales_exchanges (
        company_id, branch_id, exchange_number, sales_return_id, replacement_sale_id,
        exchange_date, returned_amount, replacement_amount, status, notes, created_by
      )
      VALUES ($1, $2, $3, $4, $5, COALESCE($6::TIMESTAMPTZ, NOW()), $7, $8, 'draft', $9, $10)
      RETURNING id
    `,
    [
      data.company_id,
      data.branch_id,
      data.exchange_number,
      data.sales_return_id,
      data.replacement_sale_id ?? null,
      data.exchange_date ?? null,
      data.returned_amount,
      data.replacement_amount,
      data.notes ?? null,
      data.created_by ?? null,
    ]
  );
  return res.rows[0].id;
};

export const updateSalesExchangeHeader = async (id, data, client) => {
  const fields = ['replacement_sale_id', 'returned_amount', 'replacement_amount', 'status', 'notes', 'posted_by', 'posted_at'];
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
  values.push(id);
  await client.query(`UPDATE sales_exchanges SET ${updates.join(', ')} WHERE id = $${idx}`, values);
};

export const replaceSalesExchangeItems = async (companyId, exchangeId, items = [], client) => {
  await client.query(
    `DELETE FROM sales_exchange_items WHERE company_id = $1 AND sales_exchange_id = $2`,
    [companyId, exchangeId]
  );
  const inserted = [];
  for (const item of items) {
    const res = await client.query(
      `
        INSERT INTO sales_exchange_items (
          company_id, sales_exchange_id, sales_return_item_id, replacement_sale_item_id,
          returned_quantity, replacement_quantity
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING *
      `,
      [
        companyId,
        exchangeId,
        item.sales_return_item_id,
        item.replacement_sale_item_id ?? null,
        item.returned_quantity,
        item.replacement_quantity ?? 0,
      ]
    );
    inserted.push(res.rows[0]);
  }
  return inserted;
};

export const getSalesExchangeStats = async (companyId = null, branchId = null) => {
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
        COUNT(*)::INT AS total_exchanges,
        COUNT(*) FILTER (WHERE status = 'draft')::INT AS draft_count,
        COUNT(*) FILTER (WHERE status = 'posted')::INT AS posted_count,
        COUNT(*) FILTER (WHERE status = 'cancelled')::INT AS cancelled_count,
        COALESCE(SUM(returned_amount) FILTER (WHERE status = 'posted'), 0)::NUMERIC(18,2) AS total_returned_amount,
        COALESCE(SUM(replacement_amount) FILTER (WHERE status = 'posted'), 0)::NUMERIC(18,2) AS total_replacement_amount,
        COALESCE(SUM(customer_difference) FILTER (WHERE status = 'posted'), 0)::NUMERIC(18,2) AS net_customer_difference
      FROM sales_exchanges
      ${where}
    `,
    values
  );
  return res.rows[0] || {};
};
