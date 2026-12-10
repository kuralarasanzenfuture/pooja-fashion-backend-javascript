import { getDatabasePool } from '../../../database/connection.js';
import { GOODS_RECEIPT_SORT_FIELDS } from './goodsReceipt.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_GRN_BASE = `
  SELECT
    gr.*,
    b.branch_code,
    b.branch_name,
    s.supplier_code,
    s.supplier_name,
    po.order_no,
    sl.location_code,
    sl.location_name,
    (
      SELECT COUNT(*)::INT
      FROM goods_receipt_items gri
      WHERE gri.company_id = gr.company_id AND gri.goods_receipt_id = gr.id
    ) AS item_count
  FROM goods_receipts gr
  JOIN branches b ON gr.company_id = b.company_id AND gr.branch_id = b.id
  JOIN suppliers s ON gr.company_id = s.company_id AND gr.supplier_id = s.id
  JOIN stock_locations sl ON gr.company_id = sl.company_id AND gr.stock_location_id = sl.id
  LEFT JOIN purchase_orders po ON gr.company_id = po.company_id AND gr.purchase_order_id = po.id
`;

const VALID_SORT_COLUMNS = {
  [GOODS_RECEIPT_SORT_FIELDS.ID]: 'gr.id',
  [GOODS_RECEIPT_SORT_FIELDS.RECEIPT_DATE]: 'gr.receipt_date',
  [GOODS_RECEIPT_SORT_FIELDS.GRN_NUMBER]: 'gr.grn_number',
  [GOODS_RECEIPT_SORT_FIELDS.STATUS]: 'gr.status',
  [GOODS_RECEIPT_SORT_FIELDS.CREATED_AT]: 'gr.created_at',
};

const buildWhereClause = (filters = {}) => {
  const {
    company_id,
    branch_id,
    supplier_id,
    purchase_order_id,
    stock_location_id,
    status,
    from_date,
    to_date,
    search,
  } = filters;

  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`gr.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (branch_id !== undefined && branch_id !== null) {
    conditions.push(`gr.branch_id = $${idx++}`);
    values.push(branch_id);
  }
  if (supplier_id !== undefined && supplier_id !== null) {
    conditions.push(`gr.supplier_id = $${idx++}`);
    values.push(supplier_id);
  }
  if (purchase_order_id !== undefined && purchase_order_id !== null) {
    conditions.push(`gr.purchase_order_id = $${idx++}`);
    values.push(purchase_order_id);
  }
  if (stock_location_id !== undefined && stock_location_id !== null) {
    conditions.push(`gr.stock_location_id = $${idx++}`);
    values.push(stock_location_id);
  }
  if (status) {
    conditions.push(`gr.status = $${idx++}`);
    values.push(status);
  }
  if (from_date) {
    conditions.push(`gr.receipt_date >= $${idx++}::DATE`);
    values.push(from_date);
  }
  if (to_date) {
    conditions.push(`gr.receipt_date <= $${idx++}::DATE`);
    values.push(to_date);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      gr.grn_number ILIKE $${idx}
      OR COALESCE(gr.supplier_delivery_reference, '') ILIKE $${idx}
      OR s.supplier_name ILIKE $${idx}
      OR COALESCE(po.order_no, '') ILIKE $${idx}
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

export const findGoodsReceipts = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM goods_receipts gr
      JOIN suppliers s ON gr.company_id = s.company_id AND gr.supplier_id = s.id
      LEFT JOIN purchase_orders po ON gr.company_id = po.company_id AND gr.purchase_order_id = po.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'gr.receipt_date';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_GRN_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, gr.id ${order}
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findGoodsReceiptItems = async (companyId, grnId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT
        gri.*,
        p.product_code,
        p.product_name,
        pv.variant_code,
        pv.variant_name,
        u.unit_code,
        u.unit_name
      FROM goods_receipt_items gri
      JOIN products p ON gri.product_id = p.id
      JOIN product_variants pv ON gri.variant_id = pv.id
      LEFT JOIN units u ON gri.unit_id = u.id
      WHERE gri.company_id = $1 AND gri.goods_receipt_id = $2
      ORDER BY gri.id ASC
    `,
    [companyId, grnId]
  );
  return res.rows;
};

export const findGoodsReceiptById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      ${SELECT_GRN_BASE}
      WHERE gr.id = $1
    `,
    [id]
  );
  if (res.rowCount === 0) return null;
  const header = res.rows[0];
  header.items = await findGoodsReceiptItems(header.company_id, header.id, client);
  return header;
};

export const findGoodsReceiptsByPoId = async (companyId, poId) => {
  const pool = getPool();
  const res = await pool.query(
    `
      ${SELECT_GRN_BASE}
      WHERE gr.company_id = $1 AND gr.purchase_order_id = $2
      ORDER BY gr.receipt_date DESC, gr.id DESC
    `,
    [companyId, poId]
  );
  return res.rows;
};

export const lockGoodsReceiptById = async (id, client) => {
  const res = await client.query('SELECT * FROM goods_receipts WHERE id = $1 FOR UPDATE', [id]);
  return res.rows[0] || null;
};

export const existsByGrnNumber = async (companyId, branchId, grnNumber, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM goods_receipts
      WHERE company_id = $1 AND branch_id = $2 AND LOWER(grn_number) = LOWER($3)
    `,
    [companyId, branchId, grnNumber]
  );
  return res.rows.length > 0;
};

export const createGoodsReceipt = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO goods_receipts (
        company_id, branch_id, supplier_id, purchase_order_id,
        stock_location_id, grn_number, receipt_date,
        supplier_delivery_reference, status, notes, received_by
      )
      VALUES (
        $1, $2, $3, $4,
        $5, $6, COALESCE($7::DATE, CURRENT_DATE),
        $8, 'draft', $9, $10
      )
      RETURNING id
    `,
    [
      data.company_id,
      data.branch_id,
      data.supplier_id,
      data.purchase_order_id ?? null,
      data.stock_location_id,
      data.grn_number,
      data.receipt_date || null,
      data.supplier_delivery_reference ?? null,
      data.notes ?? null,
      data.received_by ?? null,
    ]
  );
  return res.rows[0].id;
};

export const insertGoodsReceiptItems = async (companyId, grnId, items = [], client) => {
  for (const item of items) {
    await client.query(
      `
        INSERT INTO goods_receipt_items (
          company_id, goods_receipt_id, purchase_order_item_id,
          product_id, variant_id, unit_id,
          received_quantity, accepted_quantity, rejected_quantity,
          unit_cost, rejection_reason
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      `,
      [
        companyId,
        grnId,
        item.purchase_order_item_id ?? null,
        item.product_id,
        item.variant_id,
        item.unit_id,
        item.received_quantity,
        item.accepted_quantity,
        item.rejected_quantity,
        item.unit_cost,
        item.rejection_reason ?? null,
      ]
    );
  }
};

export const deleteGoodsReceiptItems = async (companyId, grnId, client) => {
  await client.query(
    'DELETE FROM goods_receipt_items WHERE company_id = $1 AND goods_receipt_id = $2',
    [companyId, grnId]
  );
};

export const updateGoodsReceiptHeader = async (id, data, client) => {
  const fields = [
    'purchase_order_id',
    'stock_location_id',
    'receipt_date',
    'supplier_delivery_reference',
    'notes',
  ];
  const updates = [];
  const values = [];
  let idx = 1;

  for (const f of fields) {
    if (data[f] !== undefined) {
      updates.push(f === 'receipt_date' ? `${f} = $${idx++}::DATE` : `${f} = $${idx++}`);
      values.push(data[f]);
    }
  }
  if (updates.length === 0) return;
  updates.push('updated_at = NOW()');
  values.push(id);

  await client.query(
    `UPDATE goods_receipts SET ${updates.join(', ')} WHERE id = $${idx}`,
    values
  );
};

export const hasLinkedPurchaseInvoices = async (companyId, grnId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `SELECT 1 FROM purchase_invoices WHERE company_id = $1 AND goods_receipt_id = $2 LIMIT 1`,
    [companyId, grnId]
  );
  return res.rowCount > 0;
};

export const deleteDraftGoodsReceipt = async (companyId, grnId, client) => {
  await deleteGoodsReceiptItems(companyId, grnId, client);
  await client.query('DELETE FROM goods_receipts WHERE company_id = $1 AND id = $2', [
    companyId,
    grnId,
  ]);
};
