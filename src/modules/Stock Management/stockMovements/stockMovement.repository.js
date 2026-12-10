import { getDatabasePool } from '../../../database/connection.js';
import { STOCK_MOVEMENT_SORT_FIELDS } from './stockMovement.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_MOVEMENT_BASE = `
  SELECT
    sm.*,
    b.branch_code,
    b.branch_name,
    sl.location_code,
    sl.location_name,
    p.product_code,
    p.product_name,
    pv.variant_code,
    pv.variant_name
  FROM stock_movements sm
  JOIN branches b ON sm.company_id = b.company_id AND sm.branch_id = b.id
  JOIN stock_locations sl ON sm.company_id = sl.company_id AND sm.stock_location_id = sl.id
  JOIN products p ON sm.product_id = p.id
  JOIN product_variants pv ON sm.variant_id = pv.id
`;

const VALID_SORT_COLUMNS = {
  [STOCK_MOVEMENT_SORT_FIELDS.ID]: 'sm.id',
  [STOCK_MOVEMENT_SORT_FIELDS.MOVEMENT_DATE]: 'sm.movement_date',
  [STOCK_MOVEMENT_SORT_FIELDS.MOVEMENT_NUMBER]: 'sm.movement_number',
  [STOCK_MOVEMENT_SORT_FIELDS.MOVEMENT_TYPE]: 'sm.movement_type',
  [STOCK_MOVEMENT_SORT_FIELDS.QUANTITY_IN]: 'sm.quantity_in',
  [STOCK_MOVEMENT_SORT_FIELDS.QUANTITY_OUT]: 'sm.quantity_out',
  [STOCK_MOVEMENT_SORT_FIELDS.CREATED_AT]: 'sm.created_at',
};

const buildWhereClause = (filters = {}) => {
  const {
    company_id,
    branch_id,
    stock_location_id,
    product_id,
    variant_id,
    movement_type,
    source_type,
    source_id,
    from_date,
    to_date,
    search,
  } = filters;

  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`sm.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (branch_id !== undefined && branch_id !== null) {
    conditions.push(`sm.branch_id = $${idx++}`);
    values.push(branch_id);
  }
  if (stock_location_id !== undefined && stock_location_id !== null) {
    conditions.push(`sm.stock_location_id = $${idx++}`);
    values.push(stock_location_id);
  }
  if (product_id !== undefined && product_id !== null) {
    conditions.push(`sm.product_id = $${idx++}`);
    values.push(product_id);
  }
  if (variant_id !== undefined && variant_id !== null) {
    conditions.push(`sm.variant_id = $${idx++}`);
    values.push(variant_id);
  }
  if (movement_type) {
    conditions.push(`sm.movement_type = $${idx++}`);
    values.push(movement_type);
  }
  if (source_type) {
    conditions.push(`sm.source_type = $${idx++}`);
    values.push(source_type);
  }
  if (source_id !== undefined && source_id !== null) {
    conditions.push(`sm.source_id = $${idx++}`);
    values.push(source_id);
  }
  if (from_date) {
    conditions.push(`sm.movement_date >= $${idx++}::TIMESTAMPTZ`);
    values.push(from_date);
  }
  if (to_date) {
    conditions.push(`sm.movement_date <= $${idx++}::TIMESTAMPTZ`);
    values.push(to_date);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      sm.movement_number ILIKE $${idx}
      OR COALESCE(sm.remarks, '') ILIKE $${idx}
      OR p.product_name ILIKE $${idx}
      OR COALESCE(pv.variant_name, '') ILIKE $${idx}
      OR sl.location_name ILIKE $${idx}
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

export const findStockMovements = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM stock_movements sm
      JOIN stock_locations sl ON sm.company_id = sl.company_id AND sm.stock_location_id = sl.id
      JOIN products p ON sm.product_id = p.id
      JOIN product_variants pv ON sm.variant_id = pv.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'sm.movement_date';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_MOVEMENT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, sm.id ${order}
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findStockMovementById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      ${SELECT_MOVEMENT_BASE}
      WHERE sm.id = $1
    `,
    [id]
  );
  return res.rows[0] || null;
};

export const findVariantStockCard = async (companyId, variantId, filters = {}) => {
  const pool = getPool();
  const { stock_location_id, from_date, to_date } = filters;
  const conditions = [`sm.company_id = $1`, `sm.variant_id = $2`];
  const values = [companyId, variantId];
  let idx = 3;

  if (stock_location_id) {
    conditions.push(`sm.stock_location_id = $${idx++}`);
    values.push(stock_location_id);
  }
  if (from_date) {
    conditions.push(`sm.movement_date >= $${idx++}::TIMESTAMPTZ`);
    values.push(from_date);
  }
  if (to_date) {
    conditions.push(`sm.movement_date <= $${idx++}::TIMESTAMPTZ`);
    values.push(to_date);
  }

  const res = await pool.query(
    `
      ${SELECT_MOVEMENT_BASE}
      WHERE ${conditions.join(' AND ')}
      ORDER BY sm.movement_date ASC, sm.id ASC
    `,
    values
  );
  return res.rows;
};
