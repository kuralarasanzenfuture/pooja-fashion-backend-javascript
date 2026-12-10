import { getDatabasePool } from '../../../database/connection.js';
import { PURCHASE_RETURN_SORT_FIELDS } from './purchaseReturn.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_RETURN_BASE = `
  SELECT
    pr.*,
    b.branch_code,
    b.branch_name,
    s.supplier_code,
    s.supplier_name,
    pi.invoice_number,
    pi.supplier_invoice_number,
    (
      SELECT COUNT(*)::INT
      FROM purchase_return_items pri
      WHERE pri.company_id = pr.company_id AND pri.purchase_return_id = pr.id
    ) AS item_count
  FROM purchase_returns pr
  JOIN branches b ON pr.company_id = b.company_id AND pr.branch_id = b.id
  JOIN suppliers s ON pr.company_id = s.company_id AND pr.supplier_id = s.id
  JOIN purchase_invoices pi ON pr.company_id = pi.company_id AND pr.purchase_invoice_id = pi.id
`;

const VALID_SORT_COLUMNS = {
  [PURCHASE_RETURN_SORT_FIELDS.ID]: 'pr.id',
  [PURCHASE_RETURN_SORT_FIELDS.RETURN_DATE]: 'pr.return_date',
  [PURCHASE_RETURN_SORT_FIELDS.RETURN_NUMBER]: 'pr.return_number',
  [PURCHASE_RETURN_SORT_FIELDS.STATUS]: 'pr.status',
  [PURCHASE_RETURN_SORT_FIELDS.GRAND_TOTAL]: 'pr.grand_total',
  [PURCHASE_RETURN_SORT_FIELDS.CREATED_AT]: 'pr.created_at',
};

const buildWhereClause = (filters = {}) => {
  const {
    company_id,
    branch_id,
    supplier_id,
    purchase_invoice_id,
    settlement_type,
    status,
    from_date,
    to_date,
    search,
  } = filters;

  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`pr.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (branch_id !== undefined && branch_id !== null) {
    conditions.push(`pr.branch_id = $${idx++}`);
    values.push(branch_id);
  }
  if (supplier_id !== undefined && supplier_id !== null) {
    conditions.push(`pr.supplier_id = $${idx++}`);
    values.push(supplier_id);
  }
  if (purchase_invoice_id !== undefined && purchase_invoice_id !== null) {
    conditions.push(`pr.purchase_invoice_id = $${idx++}`);
    values.push(purchase_invoice_id);
  }
  if (settlement_type) {
    conditions.push(`pr.settlement_type = $${idx++}`);
    values.push(settlement_type);
  }
  if (status) {
    conditions.push(`pr.status = $${idx++}`);
    values.push(status);
  }
  if (from_date) {
    conditions.push(`pr.return_date >= $${idx++}::DATE`);
    values.push(from_date);
  }
  if (to_date) {
    conditions.push(`pr.return_date <= $${idx++}::DATE`);
    values.push(to_date);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      pr.return_number ILIKE $${idx}
      OR COALESCE(pr.supplier_credit_note_number, '') ILIKE $${idx}
      OR s.supplier_name ILIKE $${idx}
      OR pi.invoice_number ILIKE $${idx}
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

export const findPurchaseReturns = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM purchase_returns pr
      JOIN suppliers s ON pr.company_id = s.company_id AND pr.supplier_id = s.id
      JOIN purchase_invoices pi ON pr.company_id = pi.company_id AND pr.purchase_invoice_id = pi.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'pr.return_date';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_RETURN_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, pr.id ${order}
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findPurchaseReturnItems = async (companyId, returnId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT
        pri.*,
        p.product_code,
        p.product_name,
        pv.variant_code,
        pv.variant_name
      FROM purchase_return_items pri
      JOIN products p ON pri.product_id = p.id
      JOIN product_variants pv ON pri.variant_id = pv.id
      WHERE pri.company_id = $1 AND pri.purchase_return_id = $2
      ORDER BY pri.id ASC
    `,
    [companyId, returnId]
  );
  return res.rows;
};

export const findPurchaseReturnById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      ${SELECT_RETURN_BASE}
      WHERE pr.id = $1
    `,
    [id]
  );
  if (res.rowCount === 0) return null;
  const header = res.rows[0];
  header.items = await findPurchaseReturnItems(header.company_id, header.id, client);
  return header;
};

export const findPurchaseReturnsByInvoiceId = async (companyId, invoiceId) => {
  const pool = getPool();
  const res = await pool.query(
    `
      ${SELECT_RETURN_BASE}
      WHERE pr.company_id = $1 AND pr.purchase_invoice_id = $2
      ORDER BY pr.return_date DESC, pr.id DESC
    `,
    [companyId, invoiceId]
  );
  return res.rows;
};

export const lockPurchaseReturnById = async (id, client) => {
  const res = await client.query('SELECT * FROM purchase_returns WHERE id = $1 FOR UPDATE', [id]);
  return res.rows[0] || null;
};

export const existsByReturnNumber = async (companyId, branchId, returnNumber, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM purchase_returns
      WHERE company_id = $1 AND branch_id = $2 AND LOWER(return_number) = LOWER($3)
    `,
    [companyId, branchId, returnNumber]
  );
  return res.rows.length > 0;
};

export const getPostedReturnedQtyForInvoiceItem = async (
  companyId,
  invoiceItemId,
  client
) => {
  const res = await client.query(
    `
      SELECT COALESCE(SUM(pri.quantity), 0)::NUMERIC(18,3) AS returned_qty
      FROM purchase_return_items pri
      JOIN purchase_returns pr
        ON pri.company_id = pr.company_id AND pri.purchase_return_id = pr.id
      WHERE pr.company_id = $1
        AND pri.purchase_invoice_item_id = $2
        AND pr.status = 'posted'
    `,
    [companyId, invoiceItemId]
  );
  return Number(res.rows[0]?.returned_qty || 0);
};

export const createPurchaseReturn = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO purchase_returns (
        company_id, branch_id, supplier_id, purchase_invoice_id,
        return_number, supplier_credit_note_number, return_date,
        reason, settlement_type, status, subtotal, tax_amount, grand_total
      )
      VALUES (
        $1, $2, $3, $4,
        $5, $6, COALESCE($7::DATE, CURRENT_DATE),
        $8, $9, 'draft', $10, $11, $12
      )
      RETURNING id
    `,
    [
      data.company_id,
      data.branch_id,
      data.supplier_id,
      data.purchase_invoice_id,
      data.return_number,
      data.supplier_credit_note_number ?? null,
      data.return_date || null,
      data.reason ?? null,
      data.settlement_type,
      data.subtotal,
      data.tax_amount,
      data.grand_total,
    ]
  );
  return res.rows[0].id;
};

export const insertPurchaseReturnItems = async (companyId, returnId, items = [], client) => {
  for (const item of items) {
    await client.query(
      `
        INSERT INTO purchase_return_items (
          company_id, purchase_return_id, purchase_invoice_item_id,
          product_id, variant_id, quantity, unit_cost, tax_amount, line_total
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      `,
      [
        companyId,
        returnId,
        item.purchase_invoice_item_id,
        item.product_id,
        item.variant_id,
        item.quantity,
        item.unit_cost,
        item.tax_amount,
        item.line_total,
      ]
    );
  }
};

export const deletePurchaseReturnItems = async (companyId, returnId, client) => {
  await client.query(
    'DELETE FROM purchase_return_items WHERE company_id = $1 AND purchase_return_id = $2',
    [companyId, returnId]
  );
};

export const updatePurchaseReturnHeader = async (id, data, client) => {
  const fields = [
    'supplier_credit_note_number',
    'return_date',
    'reason',
    'settlement_type',
    'subtotal',
    'tax_amount',
    'grand_total',
  ];
  const updates = [];
  const values = [];
  let idx = 1;

  for (const f of fields) {
    if (data[f] !== undefined) {
      updates.push(f === 'return_date' ? `${f} = $${idx++}::DATE` : `${f} = $${idx++}`);
      values.push(data[f]);
    }
  }
  if (updates.length === 0) return;
  values.push(id);

  await client.query(`UPDATE purchase_returns SET ${updates.join(', ')} WHERE id = $${idx}`, values);
};

export const deleteDraftReturn = async (companyId, returnId, client) => {
  await deletePurchaseReturnItems(companyId, returnId, client);
  await client.query('DELETE FROM purchase_returns WHERE company_id = $1 AND id = $2', [
    companyId,
    returnId,
  ]);
};
