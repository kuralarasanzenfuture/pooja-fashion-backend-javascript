import { getDatabasePool } from '../../../database/connection.js';
import { STOCK_LOCATION_SORT_FIELDS } from './stockLocation.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_LOCATION_BASE = `
  SELECT
    sl.*,
    b.branch_code,
    b.branch_name,
    (
      SELECT COUNT(*)::INT
      FROM stock_balances sb
      WHERE sb.company_id = sl.company_id
        AND sb.stock_location_id = sl.id
        AND sb.quantity_on_hand <> 0
    ) AS sku_count
  FROM stock_locations sl
  JOIN branches b ON sl.company_id = b.company_id AND sl.branch_id = b.id
`;

const VALID_SORT_COLUMNS = {
  [STOCK_LOCATION_SORT_FIELDS.ID]: 'sl.id',
  [STOCK_LOCATION_SORT_FIELDS.LOCATION_CODE]: 'sl.location_code',
  [STOCK_LOCATION_SORT_FIELDS.LOCATION_NAME]: 'sl.location_name',
  [STOCK_LOCATION_SORT_FIELDS.LOCATION_TYPE]: 'sl.location_type',
  [STOCK_LOCATION_SORT_FIELDS.IS_DEFAULT]: 'sl.is_default',
  [STOCK_LOCATION_SORT_FIELDS.IS_ACTIVE]: 'sl.is_active',
  [STOCK_LOCATION_SORT_FIELDS.CREATED_AT]: 'sl.created_at',
};

const buildWhereClause = (filters = {}) => {
  const { company_id, branch_id, location_type, is_active, search } = filters;
  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`sl.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (branch_id !== undefined && branch_id !== null) {
    conditions.push(`sl.branch_id = $${idx++}`);
    values.push(branch_id);
  }
  if (location_type) {
    conditions.push(`sl.location_type = $${idx++}`);
    values.push(location_type);
  }
  if (is_active !== undefined && is_active !== null) {
    conditions.push(`sl.is_active = $${idx++}`);
    values.push(is_active);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      sl.location_code ILIKE $${idx}
      OR sl.location_name ILIKE $${idx}
      OR b.branch_name ILIKE $${idx}
      OR COALESCE(sl.description, '') ILIKE $${idx}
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

export const findStockLocations = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM stock_locations sl
      JOIN branches b ON sl.company_id = b.company_id AND sl.branch_id = b.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'sl.id';
  const order =
    String(filters.sortOrder || filters.sort_order || 'asc').toUpperCase() === 'DESC'
      ? 'DESC'
      : 'ASC';

  const rowsResult = await pool.query(
    `
      ${SELECT_LOCATION_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, sl.id ASC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findAllStockLocations = async (filters = {}) => {
  const pool = getPool();
  const { whereClause, values } = buildWhereClause(filters);
  const result = await pool.query(
    `
      ${SELECT_LOCATION_BASE}
      ${whereClause}
      ORDER BY sl.is_default DESC, sl.location_name ASC
    `,
    values
  );
  return result.rows;
};

export const findStockLocationStats = async (companyId = null, branchId = null) => {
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

  const result = await pool.query(
    `
      SELECT
        COUNT(*)::INT AS total_locations,
        COUNT(*) FILTER (WHERE is_active = TRUE)::INT AS active_locations,
        COUNT(*) FILTER (WHERE is_active = FALSE)::INT AS inactive_locations,
        COUNT(*) FILTER (WHERE location_type = 'shop')::INT AS shop_locations,
        COUNT(*) FILTER (WHERE location_type = 'warehouse')::INT AS warehouse_locations,
        COUNT(*) FILTER (WHERE location_type = 'damaged')::INT AS damaged_locations
      FROM stock_locations
      ${whereClause}
    `,
    values
  );
  return result.rows[0] || {};
};

export const findStockLocationById = async (id, db = null) => {
  const client = db || getPool();
  const result = await client.query(
    `
      ${SELECT_LOCATION_BASE}
      WHERE sl.id = $1
    `,
    [id]
  );
  return result.rows[0] || null;
};

export const existsByCode = async (companyId, branchId, code, excludeId = null, db = null) => {
  const client = db || getPool();
  const result = await client.query(
    `
      SELECT id FROM stock_locations
      WHERE company_id = $1
        AND branch_id = $2
        AND LOWER(location_code) = LOWER($3)
        ${excludeId ? 'AND id <> $4' : ''}
    `,
    excludeId ? [companyId, branchId, code, excludeId] : [companyId, branchId, code]
  );
  return result.rows.length > 0;
};

export const clearDefaultInBranch = async (companyId, branchId, excludeId = null, db = null) => {
  const client = db || getPool();
  await client.query(
    `
      UPDATE stock_locations
      SET is_default = FALSE, updated_at = NOW()
      WHERE company_id = $1
        AND branch_id = $2
        AND is_default = TRUE
        ${excludeId ? 'AND id <> $3' : ''}
    `,
    excludeId ? [companyId, branchId, excludeId] : [companyId, branchId]
  );
};

export const createStockLocation = async (data, db = null) => {
  const client = db || getPool();
  const result = await client.query(
    `
      INSERT INTO stock_locations (
        company_id, branch_id, location_code, location_name, location_type,
        description, is_default, is_active, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING id
    `,
    [
      data.company_id,
      data.branch_id,
      data.location_code,
      data.location_name,
      data.location_type,
      data.description ?? null,
      Boolean(data.is_default),
      data.is_active ?? true,
      data.created_by ?? null,
    ]
  );
  return findStockLocationById(result.rows[0].id, client);
};

export const updateStockLocation = async (id, data, db = null) => {
  const client = db || getPool();
  const allowedFields = [
    'location_code',
    'location_name',
    'location_type',
    'description',
    'is_default',
    'is_active',
    'updated_by',
  ];

  const updates = [];
  const values = [];
  let idx = 1;

  for (const field of allowedFields) {
    if (data[field] !== undefined) {
      updates.push(`${field} = $${idx++}`);
      values.push(data[field]);
    }
  }

  if (updates.length === 0) {
    return findStockLocationById(id, client);
  }

  updates.push('updated_at = NOW()');
  values.push(id);

  const result = await client.query(
    `
      UPDATE stock_locations
      SET ${updates.join(', ')}
      WHERE id = $${idx}
      RETURNING id
    `,
    values
  );

  if (result.rows.length === 0) return null;
  return findStockLocationById(result.rows[0].id, client);
};

export const hasLinkedStockActivity = async (companyId, locationId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT (
        EXISTS(SELECT 1 FROM stock_balances WHERE company_id = $1 AND stock_location_id = $2)
        OR EXISTS(SELECT 1 FROM stock_movements WHERE company_id = $1 AND stock_location_id = $2)
        OR EXISTS(SELECT 1 FROM goods_receipts WHERE company_id = $1 AND stock_location_id = $2)
        OR EXISTS(SELECT 1 FROM stock_transfers WHERE company_id = $1 AND (from_location_id = $2 OR to_location_id = $2))
        OR EXISTS(SELECT 1 FROM stock_adjustments WHERE company_id = $1 AND stock_location_id = $2)
        OR EXISTS(SELECT 1 FROM stock_counts WHERE company_id = $1 AND stock_location_id = $2)
        OR EXISTS(SELECT 1 FROM stock_reservations WHERE company_id = $1 AND stock_location_id = $2)
      ) AS is_linked
    `,
    [companyId, locationId]
  );
  return Boolean(res.rows[0]?.is_linked);
};

export const deleteStockLocation = async (id, db = null) => {
  const client = db || getPool();
  const result = await client.query('DELETE FROM stock_locations WHERE id = $1 RETURNING *', [id]);
  return result.rows[0] || null;
};
