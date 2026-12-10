import { getDatabasePool } from '../../../database/connection.js';
import { STOCK_ADJUSTMENT_SORT_FIELDS } from './stockAdjustment.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_ADJUSTMENT_BASE = `
  SELECT
    sa.*,
    b.branch_code,
    b.branch_name,
    sl.location_code,
    sl.location_name,
    (
      SELECT COUNT(*)::INT
      FROM stock_adjustment_items sai
      WHERE sai.company_id = sa.company_id AND sai.stock_adjustment_id = sa.id
    ) AS item_count
  FROM stock_adjustments sa
  JOIN branches b ON sa.company_id = b.company_id AND sa.branch_id = b.id
  JOIN stock_locations sl ON sa.company_id = sl.company_id AND sa.stock_location_id = sl.id
`;

const VALID_SORT_COLUMNS = {
  [STOCK_ADJUSTMENT_SORT_FIELDS.ID]: 'sa.id',
  [STOCK_ADJUSTMENT_SORT_FIELDS.ADJUSTMENT_DATE]: 'sa.adjustment_date',
  [STOCK_ADJUSTMENT_SORT_FIELDS.ADJUSTMENT_NUMBER]: 'sa.adjustment_number',
  [STOCK_ADJUSTMENT_SORT_FIELDS.ADJUSTMENT_REASON]: 'sa.adjustment_reason',
  [STOCK_ADJUSTMENT_SORT_FIELDS.STATUS]: 'sa.status',
  [STOCK_ADJUSTMENT_SORT_FIELDS.CREATED_AT]: 'sa.created_at',
};

const buildWhereClause = (filters = {}) => {
  const {
    company_id,
    branch_id,
    stock_location_id,
    adjustment_reason,
    status,
    from_date,
    to_date,
    search,
  } = filters;

  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`sa.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (branch_id !== undefined && branch_id !== null) {
    conditions.push(`sa.branch_id = $${idx++}`);
    values.push(branch_id);
  }
  if (stock_location_id !== undefined && stock_location_id !== null) {
    conditions.push(`sa.stock_location_id = $${idx++}`);
    values.push(stock_location_id);
  }
  if (adjustment_reason) {
    conditions.push(`sa.adjustment_reason = $${idx++}`);
    values.push(adjustment_reason);
  }
  if (status) {
    conditions.push(`sa.status = $${idx++}`);
    values.push(status);
  }
  if (from_date) {
    conditions.push(`sa.adjustment_date >= $${idx++}::DATE`);
    values.push(from_date);
  }
  if (to_date) {
    conditions.push(`sa.adjustment_date <= $${idx++}::DATE`);
    values.push(to_date);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      sa.adjustment_number ILIKE $${idx}
      OR COALESCE(sa.remarks, '') ILIKE $${idx}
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

export const findStockAdjustments = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM stock_adjustments sa
      JOIN stock_locations sl ON sa.company_id = sl.company_id AND sa.stock_location_id = sl.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'sa.adjustment_date';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_ADJUSTMENT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, sa.id ${order}
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findStockAdjustmentItems = async (companyId, adjustmentId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT
        sai.*,
        p.product_code,
        p.product_name,
        pv.variant_code,
        pv.variant_name
      FROM stock_adjustment_items sai
      JOIN products p ON sai.product_id = p.id
      JOIN product_variants pv ON sai.variant_id = pv.id
      WHERE sai.company_id = $1 AND sai.stock_adjustment_id = $2
      ORDER BY sai.id ASC
    `,
    [companyId, adjustmentId]
  );
  return res.rows;
};

export const findStockAdjustmentById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      ${SELECT_ADJUSTMENT_BASE}
      WHERE sa.id = $1
    `,
    [id]
  );
  if (res.rowCount === 0) return null;
  const header = res.rows[0];
  header.items = await findStockAdjustmentItems(header.company_id, header.id, client);
  return header;
};

export const lockStockAdjustmentById = async (id, client) => {
  const res = await client.query('SELECT * FROM stock_adjustments WHERE id = $1 FOR UPDATE', [id]);
  return res.rows[0] || null;
};

export const existsByAdjustmentNumber = async (companyId, branchId, number, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM stock_adjustments
      WHERE company_id = $1 AND branch_id = $2 AND LOWER(adjustment_number) = LOWER($3)
    `,
    [companyId, branchId, number]
  );
  return res.rows.length > 0;
};

export const createStockAdjustment = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO stock_adjustments (
        company_id, branch_id, stock_location_id, adjustment_number,
        adjustment_date, adjustment_reason, status, remarks, created_by
      )
      VALUES ($1, $2, $3, $4, COALESCE($5::DATE, CURRENT_DATE), $6, 'draft', $7, $8)
      RETURNING id
    `,
    [
      data.company_id,
      data.branch_id,
      data.stock_location_id,
      data.adjustment_number,
      data.adjustment_date || null,
      data.adjustment_reason,
      data.remarks ?? null,
      data.created_by ?? null,
    ]
  );
  return res.rows[0].id;
};

export const insertAdjustmentItems = async (companyId, adjustmentId, items = [], client) => {
  for (const item of items) {
    await client.query(
      `
        INSERT INTO stock_adjustment_items (
          company_id, stock_adjustment_id, product_id, variant_id,
          adjustment_type, quantity, unit_cost, remarks
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `,
      [
        companyId,
        adjustmentId,
        item.product_id,
        item.variant_id,
        item.adjustment_type,
        Number(item.quantity),
        Number(item.unit_cost || 0),
        item.remarks ?? null,
      ]
    );
  }
};

export const deleteAdjustmentItems = async (companyId, adjustmentId, client) => {
  await client.query(
    'DELETE FROM stock_adjustment_items WHERE company_id = $1 AND stock_adjustment_id = $2',
    [companyId, adjustmentId]
  );
};

export const updateStockAdjustmentHeader = async (id, data, client) => {
  const fields = ['stock_location_id', 'adjustment_date', 'adjustment_reason', 'remarks'];
  const updates = [];
  const values = [];
  let idx = 1;

  for (const f of fields) {
    if (data[f] !== undefined) {
      updates.push(f === 'adjustment_date' ? `${f} = $${idx++}::DATE` : `${f} = $${idx++}`);
      values.push(data[f]);
    }
  }

  if (updates.length === 0) return;
  values.push(id);
  await client.query(
    `UPDATE stock_adjustments SET ${updates.join(', ')} WHERE id = $${idx}`,
    values
  );
};

export const deleteDraftAdjustment = async (companyId, adjustmentId, client) => {
  await deleteAdjustmentItems(companyId, adjustmentId, client);
  await client.query('DELETE FROM stock_adjustments WHERE company_id = $1 AND id = $2', [
    companyId,
    adjustmentId,
  ]);
};
