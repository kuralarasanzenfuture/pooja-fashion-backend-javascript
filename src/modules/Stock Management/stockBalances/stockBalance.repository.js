import { getDatabasePool } from '../../../database/connection.js';
import { STOCK_BALANCE_SORT_FIELDS } from './stockBalance.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_BALANCE_BASE = `
  SELECT
    sb.*,
    sl.branch_id,
    sl.location_code,
    sl.location_name,
    sl.location_type,
    b.branch_code,
    b.branch_name,
    p.product_code,
    p.product_name,
    pv.variant_code,
    pv.variant_name,
    COALESCE(
      (
        SELECT pvi.sku
        FROM product_variant_items pvi
        WHERE pvi.company_id = sb.company_id AND pvi.variant_id = sb.variant_id
        ORDER BY pvi.is_default DESC, pvi.id ASC
        LIMIT 1
      ),
      pv.variant_code,
      p.product_code
    ) AS sku
  FROM stock_balances sb
  JOIN stock_locations sl ON sb.company_id = sl.company_id AND sb.stock_location_id = sl.id
  JOIN branches b ON sl.company_id = b.company_id AND sl.branch_id = b.id
  JOIN products p ON sb.product_id = p.id
  JOIN product_variants pv ON sb.variant_id = pv.id
`;

const VALID_SORT_COLUMNS = {
  [STOCK_BALANCE_SORT_FIELDS.ID]: 'sb.id',
  [STOCK_BALANCE_SORT_FIELDS.PRODUCT_NAME]: 'p.product_name',
  [STOCK_BALANCE_SORT_FIELDS.QUANTITY_ON_HAND]: 'sb.quantity_on_hand',
  [STOCK_BALANCE_SORT_FIELDS.QUANTITY_RESERVED]: 'sb.quantity_reserved',
  [STOCK_BALANCE_SORT_FIELDS.AVAILABLE_QUANTITY]: 'sb.available_quantity',
  [STOCK_BALANCE_SORT_FIELDS.AVERAGE_COST]: 'sb.average_cost',
  [STOCK_BALANCE_SORT_FIELDS.UPDATED_AT]: 'sb.updated_at',
};

const buildWhereClause = (filters = {}) => {
  const {
    company_id,
    branch_id,
    stock_location_id,
    product_id,
    variant_id,
    only_in_stock,
    max_available,
    search,
  } = filters;

  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`sb.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (branch_id !== undefined && branch_id !== null) {
    conditions.push(`sl.branch_id = $${idx++}`);
    values.push(branch_id);
  }
  if (stock_location_id !== undefined && stock_location_id !== null) {
    conditions.push(`sb.stock_location_id = $${idx++}`);
    values.push(stock_location_id);
  }
  if (product_id !== undefined && product_id !== null) {
    conditions.push(`sb.product_id = $${idx++}`);
    values.push(product_id);
  }
  if (variant_id !== undefined && variant_id !== null) {
    conditions.push(`sb.variant_id = $${idx++}`);
    values.push(variant_id);
  }
  if (only_in_stock === true) {
    conditions.push(`sb.quantity_on_hand > 0`);
  }
  if (max_available !== undefined && max_available !== null && max_available !== '') {
    conditions.push(`sb.available_quantity <= $${idx++}`);
    values.push(Number(max_available));
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      p.product_name ILIKE $${idx}
      OR p.product_code ILIKE $${idx}
      OR COALESCE(pv.variant_name, '') ILIKE $${idx}
      OR COALESCE(pv.variant_code, '') ILIKE $${idx}
      OR sl.location_name ILIKE $${idx}
      OR sl.location_code ILIKE $${idx}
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

export const findStockBalances = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM stock_balances sb
      JOIN stock_locations sl ON sb.company_id = sl.company_id AND sb.stock_location_id = sl.id
      JOIN products p ON sb.product_id = p.id
      JOIN product_variants pv ON sb.variant_id = pv.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'sb.updated_at';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_BALANCE_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, sb.id ASC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findStockBalanceSummary = async (filters = {}) => {
  const pool = getPool();
  const { company_id, branch_id, stock_location_id } = filters;
  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`sb.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (branch_id !== undefined && branch_id !== null) {
    conditions.push(`sl.branch_id = $${idx++}`);
    values.push(branch_id);
  }
  if (stock_location_id !== undefined && stock_location_id !== null) {
    conditions.push(`sb.stock_location_id = $${idx++}`);
    values.push(stock_location_id);
  }
  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  const res = await pool.query(
    `
      SELECT
        COUNT(*)::INT AS total_balance_rows,
        COUNT(*) FILTER (WHERE sb.quantity_on_hand > 0)::INT AS in_stock_rows,
        COUNT(*) FILTER (WHERE sb.available_quantity <= 0)::INT AS out_of_stock_rows,
        COALESCE(SUM(sb.quantity_on_hand), 0)::NUMERIC(18,3) AS total_quantity_on_hand,
        COALESCE(SUM(sb.quantity_reserved), 0)::NUMERIC(18,3) AS total_quantity_reserved,
        COALESCE(SUM(sb.available_quantity), 0)::NUMERIC(18,3) AS total_available_quantity,
        COALESCE(SUM(sb.quantity_on_hand * sb.average_cost), 0)::NUMERIC(18,2) AS total_valuation
      FROM stock_balances sb
      JOIN stock_locations sl ON sb.company_id = sl.company_id AND sb.stock_location_id = sl.id
      ${whereClause}
    `,
    values
  );
  return res.rows[0] || {};
};

export const findStockBalanceById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      ${SELECT_BALANCE_BASE}
      WHERE sb.id = $1
    `,
    [id]
  );
  return res.rows[0] || null;
};

export const findBalancesByLocationId = async (companyId, locationId) => {
  const pool = getPool();
  const res = await pool.query(
    `
      ${SELECT_BALANCE_BASE}
      WHERE sb.company_id = $1 AND sb.stock_location_id = $2
      ORDER BY p.product_name ASC, sb.id ASC
    `,
    [companyId, locationId]
  );
  return res.rows;
};

export const findBalancesByVariantId = async (companyId, variantId) => {
  const pool = getPool();
  const res = await pool.query(
    `
      ${SELECT_BALANCE_BASE}
      WHERE sb.company_id = $1 AND sb.variant_id = $2
      ORDER BY sl.is_default DESC, sl.location_name ASC
    `,
    [companyId, variantId]
  );
  return res.rows;
};
