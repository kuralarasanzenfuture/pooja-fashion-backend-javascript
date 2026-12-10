import { getDatabasePool } from '../../../database/connection.js';
import { PURCHASE_ORDER_SORT_FIELDS } from './purchaseOrder.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_PO_BASE = `
  SELECT
    po.*,
    b.branch_code,
    b.branch_name,
    s.supplier_code,
    s.supplier_name,
    (
      SELECT COUNT(*)::INT
      FROM purchase_order_items poi
      WHERE poi.company_id = po.company_id AND poi.purchase_order_id = po.id
    ) AS item_count
  FROM purchase_orders po
  JOIN branches b ON po.company_id = b.company_id AND po.branch_id = b.id
  JOIN suppliers s ON po.company_id = s.company_id AND po.supplier_id = s.id
`;

const VALID_SORT_COLUMNS = {
  [PURCHASE_ORDER_SORT_FIELDS.ID]: 'po.id',
  [PURCHASE_ORDER_SORT_FIELDS.ORDER_DATE]: 'po.order_date',
  [PURCHASE_ORDER_SORT_FIELDS.ORDER_NO]: 'po.order_no',
  [PURCHASE_ORDER_SORT_FIELDS.ORDER_STATUS]: 'po.order_status',
  [PURCHASE_ORDER_SORT_FIELDS.GRAND_TOTAL]: 'po.grand_total',
  [PURCHASE_ORDER_SORT_FIELDS.CREATED_AT]: 'po.created_at',
};

const buildWhereClause = (filters = {}) => {
  const {
    company_id,
    branch_id,
    supplier_id,
    order_status,
    from_date,
    to_date,
    search,
  } = filters;

  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`po.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (branch_id !== undefined && branch_id !== null) {
    conditions.push(`po.branch_id = $${idx++}`);
    values.push(branch_id);
  }
  if (supplier_id !== undefined && supplier_id !== null) {
    conditions.push(`po.supplier_id = $${idx++}`);
    values.push(supplier_id);
  }
  if (order_status) {
    conditions.push(`po.order_status = $${idx++}`);
    values.push(order_status);
  }
  if (from_date) {
    conditions.push(`po.order_date >= $${idx++}::DATE`);
    values.push(from_date);
  }
  if (to_date) {
    conditions.push(`po.order_date <= $${idx++}::DATE`);
    values.push(to_date);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      po.order_no ILIKE $${idx}
      OR COALESCE(po.supplier_reference, '') ILIKE $${idx}
      OR s.supplier_code ILIKE $${idx}
      OR s.supplier_name ILIKE $${idx}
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

export const findPurchaseOrders = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM purchase_orders po
      JOIN suppliers s ON po.company_id = s.company_id AND po.supplier_id = s.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'po.order_date';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_PO_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, po.id ${order}
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findPurchaseOrderStats = async (companyId = null, branchId = null) => {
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

  const res = await pool.query(
    `
      SELECT
        COUNT(*)::INT AS total_orders,
        COUNT(*) FILTER (WHERE order_status = 'draft')::INT AS draft_orders,
        COUNT(*) FILTER (WHERE order_status IN ('sent', 'approved'))::INT AS open_orders,
        COUNT(*) FILTER (WHERE order_status = 'partially_received')::INT AS partially_received_orders,
        COUNT(*) FILTER (WHERE order_status = 'completed')::INT AS completed_orders,
        COALESCE(SUM(grand_total) FILTER (WHERE order_status <> 'cancelled'), 0)::NUMERIC(18,2) AS active_order_value
      FROM purchase_orders
      ${whereClause}
    `,
    values
  );
  return res.rows[0] || {};
};

export const findPurchaseOrderItems = async (companyId, orderId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT
        poi.*,
        u.unit_code,
        u.unit_name
      FROM purchase_order_items poi
      LEFT JOIN units u ON poi.unit_id = u.id
      WHERE poi.company_id = $1 AND poi.purchase_order_id = $2
      ORDER BY poi.id ASC
    `,
    [companyId, orderId]
  );
  return res.rows;
};

export const findPurchaseOrderById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      ${SELECT_PO_BASE}
      WHERE po.id = $1
    `,
    [id]
  );
  if (res.rowCount === 0) return null;
  const header = res.rows[0];
  header.items = await findPurchaseOrderItems(header.company_id, header.id, client);
  return header;
};

export const findPurchaseOrdersBySupplierId = async (companyId, supplierId) => {
  const pool = getPool();
  const res = await pool.query(
    `
      ${SELECT_PO_BASE}
      WHERE po.company_id = $1 AND po.supplier_id = $2
      ORDER BY po.order_date DESC, po.id DESC
    `,
    [companyId, supplierId]
  );
  return res.rows;
};

export const lockPurchaseOrderById = async (id, client) => {
  const res = await client.query('SELECT * FROM purchase_orders WHERE id = $1 FOR UPDATE', [id]);
  return res.rows[0] || null;
};

export const existsByOrderNo = async (companyId, branchId, orderNo, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM purchase_orders
      WHERE company_id = $1 AND branch_id = $2 AND LOWER(order_no) = LOWER($3)
    `,
    [companyId, branchId, orderNo]
  );
  return res.rows.length > 0;
};

export const createPurchaseOrder = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO purchase_orders (
        company_id, branch_id, supplier_id, order_no,
        order_date, expected_delivery_date, supplier_reference,
        order_status, subtotal, discount_amount, tax_amount, grand_total,
        notes, created_by, approved_by, approved_at
      )
      VALUES (
        $1, $2, $3, $4,
        COALESCE($5::DATE, CURRENT_DATE), $6::DATE, $7,
        $8, $9, $10, $11, $12,
        $13, $14, $15, $16::TIMESTAMPTZ
      )
      RETURNING id
    `,
    [
      data.company_id,
      data.branch_id,
      data.supplier_id,
      data.order_no,
      data.order_date || null,
      data.expected_delivery_date || null,
      data.supplier_reference ?? null,
      data.order_status,
      data.subtotal,
      data.discount_amount,
      data.tax_amount,
      data.grand_total,
      data.notes ?? null,
      data.created_by ?? null,
      data.approved_by ?? null,
      data.approved_at ?? null,
    ]
  );
  return res.rows[0].id;
};

export const insertPurchaseOrderItems = async (companyId, orderId, items = [], client) => {
  for (const item of items) {
    await client.query(
      `
        INSERT INTO purchase_order_items (
          company_id, purchase_order_id, product_id, variant_id, unit_id,
          sku, product_name, variant_name,
          ordered_quantity, received_quantity, unit_cost,
          discount_amount, tax_rate, tax_amount, line_total, remarks
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, $10, $11, $12, $13, $14, $15)
      `,
      [
        companyId,
        orderId,
        item.product_id,
        item.variant_id,
        item.unit_id,
        item.sku,
        item.product_name,
        item.variant_name ?? null,
        item.ordered_quantity,
        item.unit_cost,
        item.discount_amount,
        item.tax_rate,
        item.tax_amount,
        item.line_total,
        item.remarks ?? null,
      ]
    );
  }
};

export const deletePurchaseOrderItems = async (companyId, orderId, client) => {
  await client.query(
    'DELETE FROM purchase_order_items WHERE company_id = $1 AND purchase_order_id = $2',
    [companyId, orderId]
  );
};

export const updatePurchaseOrderHeader = async (id, data, client) => {
  const fields = [
    'supplier_id',
    'order_date',
    'expected_delivery_date',
    'supplier_reference',
    'subtotal',
    'discount_amount',
    'tax_amount',
    'grand_total',
    'notes',
  ];
  const updates = [];
  const values = [];
  let idx = 1;

  for (const f of fields) {
    if (data[f] !== undefined) {
      if (f === 'order_date' || f === 'expected_delivery_date') {
        updates.push(`${f} = $${idx++}::DATE`);
      } else {
        updates.push(`${f} = $${idx++}`);
      }
      values.push(data[f]);
    }
  }
  if (updates.length === 0) return;
  updates.push('updated_at = NOW()');
  values.push(id);

  await client.query(
    `UPDATE purchase_orders SET ${updates.join(', ')} WHERE id = $${idx}`,
    values
  );
};

export const hasLinkedReceiptsOrInvoices = async (companyId, orderId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT (
        EXISTS(SELECT 1 FROM goods_receipts WHERE company_id = $1 AND purchase_order_id = $2)
        OR EXISTS(SELECT 1 FROM purchase_invoices WHERE company_id = $1 AND purchase_order_id = $2)
      ) AS is_linked
    `,
    [companyId, orderId]
  );
  return Boolean(res.rows[0]?.is_linked);
};

export const deleteDraftOrder = async (companyId, orderId, client) => {
  await deletePurchaseOrderItems(companyId, orderId, client);
  await client.query('DELETE FROM purchase_orders WHERE company_id = $1 AND id = $2', [
    companyId,
    orderId,
  ]);
};
