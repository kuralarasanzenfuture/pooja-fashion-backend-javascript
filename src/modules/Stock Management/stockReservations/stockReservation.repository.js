import { getDatabasePool } from '../../../database/connection.js';
import { STOCK_RESERVATION_SORT_FIELDS } from './stockReservation.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_RESERVATION_BASE = `
  SELECT
    sr.*,
    b.branch_code,
    b.branch_name,
    sl.location_code,
    sl.location_name,
    p.product_code,
    p.product_name,
    pv.variant_code,
    pv.variant_name
  FROM stock_reservations sr
  JOIN branches b ON sr.company_id = b.company_id AND sr.branch_id = b.id
  JOIN stock_locations sl ON sr.company_id = sl.company_id AND sr.stock_location_id = sl.id
  JOIN products p ON sr.product_id = p.id
  JOIN product_variants pv ON sr.variant_id = pv.id
`;

const VALID_SORT_COLUMNS = {
  [STOCK_RESERVATION_SORT_FIELDS.ID]: 'sr.id',
  [STOCK_RESERVATION_SORT_FIELDS.RESERVATION_NUMBER]: 'sr.reservation_number',
  [STOCK_RESERVATION_SORT_FIELDS.RESERVED_QUANTITY]: 'sr.reserved_quantity',
  [STOCK_RESERVATION_SORT_FIELDS.STATUS]: 'sr.status',
  [STOCK_RESERVATION_SORT_FIELDS.EXPIRES_AT]: 'sr.expires_at',
  [STOCK_RESERVATION_SORT_FIELDS.CREATED_AT]: 'sr.created_at',
};

const buildWhereClause = (filters = {}) => {
  const {
    company_id,
    branch_id,
    stock_location_id,
    product_id,
    variant_id,
    reference_type,
    reference_id,
    status,
    search,
  } = filters;

  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`sr.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (branch_id !== undefined && branch_id !== null) {
    conditions.push(`sr.branch_id = $${idx++}`);
    values.push(branch_id);
  }
  if (stock_location_id !== undefined && stock_location_id !== null) {
    conditions.push(`sr.stock_location_id = $${idx++}`);
    values.push(stock_location_id);
  }
  if (product_id !== undefined && product_id !== null) {
    conditions.push(`sr.product_id = $${idx++}`);
    values.push(product_id);
  }
  if (variant_id !== undefined && variant_id !== null) {
    conditions.push(`sr.variant_id = $${idx++}`);
    values.push(variant_id);
  }
  if (reference_type) {
    conditions.push(`sr.reference_type = $${idx++}`);
    values.push(reference_type);
  }
  if (reference_id !== undefined && reference_id !== null) {
    conditions.push(`sr.reference_id = $${idx++}`);
    values.push(reference_id);
  }
  if (status) {
    conditions.push(`sr.status = $${idx++}`);
    values.push(status);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      sr.reservation_number ILIKE $${idx}
      OR COALESCE(sr.remarks, '') ILIKE $${idx}
      OR p.product_name ILIKE $${idx}
      OR COALESCE(pv.variant_name, '') ILIKE $${idx}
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

export const findStockReservations = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM stock_reservations sr
      JOIN products p ON sr.product_id = p.id
      JOIN product_variants pv ON sr.variant_id = pv.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'sr.created_at';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_RESERVATION_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, sr.id ${order}
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findStockReservationById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      ${SELECT_RESERVATION_BASE}
      WHERE sr.id = $1
    `,
    [id]
  );
  return res.rows[0] || null;
};

export const lockStockReservationById = async (id, client) => {
  const res = await client.query('SELECT * FROM stock_reservations WHERE id = $1 FOR UPDATE', [id]);
  return res.rows[0] || null;
};

export const existsByReservationNumber = async (companyId, reservationNumber, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM stock_reservations
      WHERE company_id = $1 AND LOWER(reservation_number) = LOWER($2)
    `,
    [companyId, reservationNumber]
  );
  return res.rows.length > 0;
};

export const createStockReservation = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO stock_reservations (
        company_id, branch_id, stock_location_id, product_id, variant_id,
        reservation_number, reference_type, reference_id,
        reserved_quantity, status, expires_at, remarks, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'active', $10::TIMESTAMPTZ, $11, $12)
      RETURNING id
    `,
    [
      data.company_id,
      data.branch_id,
      data.stock_location_id,
      data.product_id,
      data.variant_id,
      data.reservation_number,
      data.reference_type ?? null,
      data.reference_id ?? null,
      Number(data.reserved_quantity),
      data.expires_at ?? null,
      data.remarks ?? null,
      data.created_by ?? null,
    ]
  );
  return res.rows[0].id;
};
