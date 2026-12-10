import { getDatabasePool } from '../../../database/connection.js';
import { STOCK_COUNT_SORT_FIELDS } from './stockCount.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_COUNT_BASE = `
  SELECT
    sc.*,
    b.branch_code,
    b.branch_name,
    sl.location_code,
    sl.location_name,
    (
      SELECT COUNT(*)::INT
      FROM stock_count_items sci
      WHERE sci.company_id = sc.company_id AND sci.stock_count_id = sc.id
    ) AS item_count
  FROM stock_counts sc
  JOIN branches b ON sc.company_id = b.company_id AND sc.branch_id = b.id
  JOIN stock_locations sl ON sc.company_id = sl.company_id AND sc.stock_location_id = sl.id
`;

const VALID_SORT_COLUMNS = {
  [STOCK_COUNT_SORT_FIELDS.ID]: 'sc.id',
  [STOCK_COUNT_SORT_FIELDS.COUNT_DATE]: 'sc.count_date',
  [STOCK_COUNT_SORT_FIELDS.COUNT_NUMBER]: 'sc.count_number',
  [STOCK_COUNT_SORT_FIELDS.STATUS]: 'sc.status',
  [STOCK_COUNT_SORT_FIELDS.CREATED_AT]: 'sc.created_at',
};

const buildWhereClause = (filters = {}) => {
  const { company_id, branch_id, stock_location_id, status, from_date, to_date, search } = filters;
  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`sc.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (branch_id !== undefined && branch_id !== null) {
    conditions.push(`sc.branch_id = $${idx++}`);
    values.push(branch_id);
  }
  if (stock_location_id !== undefined && stock_location_id !== null) {
    conditions.push(`sc.stock_location_id = $${idx++}`);
    values.push(stock_location_id);
  }
  if (status) {
    conditions.push(`sc.status = $${idx++}`);
    values.push(status);
  }
  if (from_date) {
    conditions.push(`sc.count_date >= $${idx++}::DATE`);
    values.push(from_date);
  }
  if (to_date) {
    conditions.push(`sc.count_date <= $${idx++}::DATE`);
    values.push(to_date);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      sc.count_number ILIKE $${idx}
      OR COALESCE(sc.notes, '') ILIKE $${idx}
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

export const findStockCounts = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM stock_counts sc
      JOIN stock_locations sl ON sc.company_id = sl.company_id AND sc.stock_location_id = sl.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'sc.count_date';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_COUNT_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, sc.id ${order}
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findStockCountItems = async (companyId, countId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT
        sci.*,
        p.product_code,
        p.product_name,
        pv.variant_code,
        pv.variant_name
      FROM stock_count_items sci
      JOIN products p ON sci.product_id = p.id
      JOIN product_variants pv ON sci.variant_id = pv.id
      WHERE sci.company_id = $1 AND sci.stock_count_id = $2
      ORDER BY sci.id ASC
    `,
    [companyId, countId]
  );
  return res.rows;
};

export const findStockCountById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      ${SELECT_COUNT_BASE}
      WHERE sc.id = $1
    `,
    [id]
  );
  if (res.rowCount === 0) return null;
  const header = res.rows[0];
  header.items = await findStockCountItems(header.company_id, header.id, client);
  return header;
};

export const lockStockCountById = async (id, client) => {
  const res = await client.query('SELECT * FROM stock_counts WHERE id = $1 FOR UPDATE', [id]);
  return res.rows[0] || null;
};

export const existsByCountNumber = async (companyId, branchId, countNumber, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM stock_counts
      WHERE company_id = $1 AND branch_id = $2 AND LOWER(count_number) = LOWER($3)
    `,
    [companyId, branchId, countNumber]
  );
  return res.rows.length > 0;
};

export const createStockCount = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO stock_counts (
        company_id, branch_id, stock_location_id, count_number,
        count_date, status, notes, created_by
      )
      VALUES ($1, $2, $3, $4, COALESCE($5::DATE, CURRENT_DATE), 'draft', $6, $7)
      RETURNING id
    `,
    [
      data.company_id,
      data.branch_id,
      data.stock_location_id,
      data.count_number,
      data.count_date || null,
      data.notes ?? null,
      data.created_by ?? null,
    ]
  );
  return res.rows[0].id;
};

export const insertCountItems = async (companyId, countId, items = [], client) => {
  for (const item of items) {
    await client.query(
      `
        INSERT INTO stock_count_items (
          company_id, stock_count_id, product_id, variant_id,
          system_quantity, counted_quantity, unit_cost, remarks
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `,
      [
        companyId,
        countId,
        item.product_id,
        item.variant_id,
        Number(item.system_quantity || 0),
        Number(item.counted_quantity || 0),
        Number(item.unit_cost || 0),
        item.remarks ?? null,
      ]
    );
  }
};

export const deleteCountItems = async (companyId, countId, client) => {
  await client.query(
    'DELETE FROM stock_count_items WHERE company_id = $1 AND stock_count_id = $2',
    [companyId, countId]
  );
};

export const updateStockCountHeader = async (id, data, client) => {
  const fields = ['count_date', 'notes'];
  const updates = [];
  const values = [];
  let idx = 1;

  for (const f of fields) {
    if (data[f] !== undefined) {
      updates.push(f === 'count_date' ? `${f} = $${idx++}::DATE` : `${f} = $${idx++}`);
      values.push(data[f]);
    }
  }
  if (updates.length === 0) return;
  values.push(id);
  await client.query(`UPDATE stock_counts SET ${updates.join(', ')} WHERE id = $${idx}`, values);
};

export const deleteDraftCount = async (companyId, countId, client) => {
  await deleteCountItems(companyId, countId, client);
  await client.query('DELETE FROM stock_counts WHERE company_id = $1 AND id = $2', [
    companyId,
    countId,
  ]);
};
