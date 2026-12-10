import { getDatabasePool } from '../../../database/connection.js';
import { STOCK_TRANSFER_SORT_FIELDS } from './stockTransfer.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_TRANSFER_BASE = `
  SELECT
    st.*,
    b.branch_code,
    b.branch_name,
    fl.location_code AS from_location_code,
    fl.location_name AS from_location_name,
    tl.location_code AS to_location_code,
    tl.location_name AS to_location_name,
    (
      SELECT COUNT(*)::INT
      FROM stock_transfer_items sti
      WHERE sti.company_id = st.company_id AND sti.stock_transfer_id = st.id
    ) AS item_count
  FROM stock_transfers st
  JOIN branches b ON st.company_id = b.company_id AND st.branch_id = b.id
  JOIN stock_locations fl ON st.company_id = fl.company_id AND st.from_location_id = fl.id
  JOIN stock_locations tl ON st.company_id = tl.company_id AND st.to_location_id = tl.id
`;

const VALID_SORT_COLUMNS = {
  [STOCK_TRANSFER_SORT_FIELDS.ID]: 'st.id',
  [STOCK_TRANSFER_SORT_FIELDS.TRANSFER_DATE]: 'st.transfer_date',
  [STOCK_TRANSFER_SORT_FIELDS.TRANSFER_NUMBER]: 'st.transfer_number',
  [STOCK_TRANSFER_SORT_FIELDS.STATUS]: 'st.status',
  [STOCK_TRANSFER_SORT_FIELDS.CREATED_AT]: 'st.created_at',
};

const buildWhereClause = (filters = {}) => {
  const {
    company_id,
    branch_id,
    from_location_id,
    to_location_id,
    status,
    from_date,
    to_date,
    search,
  } = filters;

  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`st.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (branch_id !== undefined && branch_id !== null) {
    conditions.push(`st.branch_id = $${idx++}`);
    values.push(branch_id);
  }
  if (from_location_id !== undefined && from_location_id !== null) {
    conditions.push(`st.from_location_id = $${idx++}`);
    values.push(from_location_id);
  }
  if (to_location_id !== undefined && to_location_id !== null) {
    conditions.push(`st.to_location_id = $${idx++}`);
    values.push(to_location_id);
  }
  if (status) {
    conditions.push(`st.status = $${idx++}`);
    values.push(status);
  }
  if (from_date) {
    conditions.push(`st.transfer_date >= $${idx++}::DATE`);
    values.push(from_date);
  }
  if (to_date) {
    conditions.push(`st.transfer_date <= $${idx++}::DATE`);
    values.push(to_date);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      st.transfer_number ILIKE $${idx}
      OR fl.location_name ILIKE $${idx}
      OR tl.location_name ILIKE $${idx}
      OR COALESCE(st.notes, '') ILIKE $${idx}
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

export const findStockTransfers = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM stock_transfers st
      JOIN stock_locations fl ON st.company_id = fl.company_id AND st.from_location_id = fl.id
      JOIN stock_locations tl ON st.company_id = tl.company_id AND st.to_location_id = tl.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'st.transfer_date';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_TRANSFER_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, st.id ${order}
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findStockTransferItems = async (companyId, transferId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT
        sti.*,
        p.product_code,
        p.product_name,
        pv.variant_code,
        pv.variant_name
      FROM stock_transfer_items sti
      JOIN products p ON sti.product_id = p.id
      JOIN product_variants pv ON sti.variant_id = pv.id
      WHERE sti.company_id = $1 AND sti.stock_transfer_id = $2
      ORDER BY sti.id ASC
    `,
    [companyId, transferId]
  );
  return res.rows;
};

export const findStockTransferById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      ${SELECT_TRANSFER_BASE}
      WHERE st.id = $1
    `,
    [id]
  );
  if (res.rowCount === 0) return null;
  const header = res.rows[0];
  header.items = await findStockTransferItems(header.company_id, header.id, client);
  return header;
};

export const lockStockTransferById = async (id, client) => {
  const res = await client.query(
    'SELECT * FROM stock_transfers WHERE id = $1 FOR UPDATE',
    [id]
  );
  return res.rows[0] || null;
};

export const existsByTransferNumber = async (companyId, branchId, transferNumber, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM stock_transfers
      WHERE company_id = $1 AND branch_id = $2 AND LOWER(transfer_number) = LOWER($3)
    `,
    [companyId, branchId, transferNumber]
  );
  return res.rows.length > 0;
};

export const createStockTransfer = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO stock_transfers (
        company_id, branch_id, transfer_number, transfer_date,
        from_location_id, to_location_id, status, notes, created_by
      )
      VALUES ($1, $2, $3, COALESCE($4::DATE, CURRENT_DATE), $5, $6, 'draft', $7, $8)
      RETURNING id
    `,
    [
      data.company_id,
      data.branch_id,
      data.transfer_number,
      data.transfer_date || null,
      data.from_location_id,
      data.to_location_id,
      data.notes ?? null,
      data.created_by ?? null,
    ]
  );
  return res.rows[0].id;
};

export const insertTransferItems = async (companyId, transferId, items = [], client) => {
  for (const item of items) {
    await client.query(
      `
        INSERT INTO stock_transfer_items (
          company_id, stock_transfer_id, product_id, variant_id,
          transfer_quantity, received_quantity, unit_cost, remarks
        )
        VALUES ($1, $2, $3, $4, $5, 0, $6, $7)
      `,
      [
        companyId,
        transferId,
        item.product_id,
        item.variant_id,
        Number(item.transfer_quantity),
        Number(item.unit_cost || 0),
        item.remarks ?? null,
      ]
    );
  }
};

export const deleteTransferItems = async (companyId, transferId, client) => {
  await client.query(
    'DELETE FROM stock_transfer_items WHERE company_id = $1 AND stock_transfer_id = $2',
    [companyId, transferId]
  );
};

export const updateStockTransferHeader = async (id, data, client) => {
  const fields = ['transfer_date', 'from_location_id', 'to_location_id', 'notes'];
  const updates = [];
  const values = [];
  let idx = 1;

  for (const f of fields) {
    if (data[f] !== undefined) {
      updates.push(f === 'transfer_date' ? `${f} = $${idx++}::DATE` : `${f} = $${idx++}`);
      values.push(data[f]);
    }
  }

  if (updates.length === 0) return;
  values.push(id);
  await client.query(
    `UPDATE stock_transfers SET ${updates.join(', ')} WHERE id = $${idx}`,
    values
  );
};

export const deleteDraftTransfer = async (companyId, transferId, client) => {
  await deleteTransferItems(companyId, transferId, client);
  await client.query('DELETE FROM stock_transfers WHERE company_id = $1 AND id = $2', [
    companyId,
    transferId,
  ]);
};
