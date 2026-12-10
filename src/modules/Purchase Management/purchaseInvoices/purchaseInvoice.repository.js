import { getDatabasePool } from '../../../database/connection.js';
import { PURCHASE_INVOICE_SORT_FIELDS } from './purchaseInvoice.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_INVOICE_BASE = `
  SELECT
    pi.*,
    b.branch_code,
    b.branch_name,
    s.supplier_code,
    s.supplier_name,
    po.order_no,
    gr.grn_number,
    (
      SELECT COUNT(*)::INT
      FROM purchase_invoice_items pii
      WHERE pii.company_id = pi.company_id AND pii.purchase_invoice_id = pi.id
    ) AS item_count,
    COALESCE(
      (
        SELECT SUM(ppa.allocated_amount)
        FROM purchase_payment_allocations ppa
        JOIN purchase_payments pp
          ON ppa.company_id = pp.company_id AND ppa.purchase_payment_id = pp.id
        WHERE ppa.company_id = pi.company_id
          AND ppa.purchase_invoice_id = pi.id
          AND pp.status = 'posted'
      ),
      0
    )::NUMERIC(18,2) AS paid_amount,
    COALESCE(
      (
        SELECT SUM(pr.grand_total)
        FROM purchase_returns pr
        WHERE pr.company_id = pi.company_id
          AND pr.purchase_invoice_id = pi.id
          AND pr.status = 'posted'
          AND pr.settlement_type = 'supplier_credit'
      ),
      0
    )::NUMERIC(18,2) AS returned_amount
  FROM purchase_invoices pi
  JOIN branches b ON pi.company_id = b.company_id AND pi.branch_id = b.id
  JOIN suppliers s ON pi.company_id = s.company_id AND pi.supplier_id = s.id
  LEFT JOIN purchase_orders po ON pi.company_id = po.company_id AND pi.purchase_order_id = po.id
  LEFT JOIN goods_receipts gr ON pi.company_id = gr.company_id AND pi.goods_receipt_id = gr.id
`;

const VALID_SORT_COLUMNS = {
  [PURCHASE_INVOICE_SORT_FIELDS.ID]: 'pi.id',
  [PURCHASE_INVOICE_SORT_FIELDS.INVOICE_DATE]: 'pi.invoice_date',
  [PURCHASE_INVOICE_SORT_FIELDS.DUE_DATE]: 'pi.due_date',
  [PURCHASE_INVOICE_SORT_FIELDS.INVOICE_NUMBER]: 'pi.invoice_number',
  [PURCHASE_INVOICE_SORT_FIELDS.STATUS]: 'pi.status',
  [PURCHASE_INVOICE_SORT_FIELDS.GRAND_TOTAL]: 'pi.grand_total',
  [PURCHASE_INVOICE_SORT_FIELDS.CREATED_AT]: 'pi.created_at',
};

const buildWhereClause = (filters = {}) => {
  const {
    company_id,
    branch_id,
    supplier_id,
    purchase_order_id,
    goods_receipt_id,
    status,
    only_unpaid,
    from_date,
    to_date,
    search,
  } = filters;

  const conditions = [];
  const values = [];
  let idx = 1;

  if (company_id !== undefined && company_id !== null) {
    conditions.push(`pi.company_id = $${idx++}`);
    values.push(company_id);
  }
  if (branch_id !== undefined && branch_id !== null) {
    conditions.push(`pi.branch_id = $${idx++}`);
    values.push(branch_id);
  }
  if (supplier_id !== undefined && supplier_id !== null) {
    conditions.push(`pi.supplier_id = $${idx++}`);
    values.push(supplier_id);
  }
  if (purchase_order_id !== undefined && purchase_order_id !== null) {
    conditions.push(`pi.purchase_order_id = $${idx++}`);
    values.push(purchase_order_id);
  }
  if (goods_receipt_id !== undefined && goods_receipt_id !== null) {
    conditions.push(`pi.goods_receipt_id = $${idx++}`);
    values.push(goods_receipt_id);
  }
  if (status) {
    conditions.push(`pi.status = $${idx++}`);
    values.push(status);
  }
  if (only_unpaid === true) {
    conditions.push(`pi.status IN ('posted', 'partially_paid')`);
  }
  if (from_date) {
    conditions.push(`pi.invoice_date >= $${idx++}::DATE`);
    values.push(from_date);
  }
  if (to_date) {
    conditions.push(`pi.invoice_date <= $${idx++}::DATE`);
    values.push(to_date);
  }
  if (search && String(search).trim() !== '') {
    const term = `%${String(search).trim()}%`;
    conditions.push(`(
      pi.invoice_number ILIKE $${idx}
      OR pi.supplier_invoice_number ILIKE $${idx}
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

export const findPurchaseInvoices = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhereClause(filters);

  const countResult = await pool.query(
    `
      SELECT COUNT(*)::INT AS total
      FROM purchase_invoices pi
      JOIN suppliers s ON pi.company_id = s.company_id AND pi.supplier_id = s.id
      ${whereClause}
    `,
    values
  );
  const total = Number(countResult.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 'pi.invoice_date';
  const order =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const rowsResult = await pool.query(
    `
      ${SELECT_INVOICE_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, pi.id ${order}
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: rowsResult.rows, total, page, limit };
};

export const findPurchaseInvoiceItems = async (companyId, invoiceId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT
        pii.*,
        u.unit_code,
        u.unit_name
      FROM purchase_invoice_items pii
      LEFT JOIN units u ON pii.unit_id = u.id
      WHERE pii.company_id = $1 AND pii.purchase_invoice_id = $2
      ORDER BY pii.id ASC
    `,
    [companyId, invoiceId]
  );
  return res.rows;
};

export const findPurchaseInvoiceById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      ${SELECT_INVOICE_BASE}
      WHERE pi.id = $1
    `,
    [id]
  );
  if (res.rowCount === 0) return null;
  const header = res.rows[0];
  header.items = await findPurchaseInvoiceItems(header.company_id, header.id, client);
  return header;
};

export const findPurchaseInvoicesBySupplierId = async (companyId, supplierId) => {
  const pool = getPool();
  const res = await pool.query(
    `
      ${SELECT_INVOICE_BASE}
      WHERE pi.company_id = $1 AND pi.supplier_id = $2
      ORDER BY pi.invoice_date DESC, pi.id DESC
    `,
    [companyId, supplierId]
  );
  return res.rows;
};

export const lockPurchaseInvoiceById = async (id, client) => {
  const res = await client.query('SELECT * FROM purchase_invoices WHERE id = $1 FOR UPDATE', [id]);
  return res.rows[0] || null;
};

export const existsByInvoiceNumber = async (companyId, branchId, invoiceNumber, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM purchase_invoices
      WHERE company_id = $1 AND branch_id = $2 AND LOWER(invoice_number) = LOWER($3)
    `,
    [companyId, branchId, invoiceNumber]
  );
  return res.rows.length > 0;
};

export const existsBySupplierInvoiceNumber = async (
  companyId,
  supplierId,
  supplierInvoiceNumber,
  excludeId = null,
  db = null
) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM purchase_invoices
      WHERE company_id = $1
        AND supplier_id = $2
        AND LOWER(supplier_invoice_number) = LOWER($3)
        ${excludeId ? 'AND id <> $4' : ''}
    `,
    excludeId
      ? [companyId, supplierId, supplierInvoiceNumber, excludeId]
      : [companyId, supplierId, supplierInvoiceNumber]
  );
  return res.rows.length > 0;
};

export const createPurchaseInvoice = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO purchase_invoices (
        company_id, branch_id, supplier_id, purchase_order_id, goods_receipt_id,
        invoice_number, supplier_invoice_number, invoice_date, due_date, status,
        subtotal, discount_amount, taxable_amount, cgst_amount, sgst_amount, igst_amount,
        cess_amount, freight_amount, other_charges, round_off, grand_total, notes
      )
      VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8::DATE, $9::DATE, 'draft',
        $10, $11, $12, $13, $14, $15,
        $16, $17, $18, $19, $20, $21
      )
      RETURNING id
    `,
    [
      data.company_id,
      data.branch_id,
      data.supplier_id,
      data.purchase_order_id ?? null,
      data.goods_receipt_id ?? null,
      data.invoice_number,
      data.supplier_invoice_number,
      data.invoice_date,
      data.due_date ?? null,
      data.subtotal,
      data.discount_amount,
      data.taxable_amount,
      data.cgst_amount,
      data.sgst_amount,
      data.igst_amount,
      data.cess_amount,
      data.freight_amount,
      data.other_charges,
      data.round_off,
      data.grand_total,
      data.notes ?? null,
    ]
  );
  return res.rows[0].id;
};

export const insertPurchaseInvoiceItems = async (companyId, invoiceId, items = [], client) => {
  for (const item of items) {
    await client.query(
      `
        INSERT INTO purchase_invoice_items (
          company_id, purchase_invoice_id, goods_receipt_item_id,
          product_id, variant_id, unit_id,
          sku_snapshot, product_name_snapshot, variant_name_snapshot,
          quantity, unit_cost, discount_amount, taxable_amount,
          cgst_amount, sgst_amount, igst_amount, line_total
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
      `,
      [
        companyId,
        invoiceId,
        item.goods_receipt_item_id ?? null,
        item.product_id,
        item.variant_id,
        item.unit_id,
        item.sku_snapshot,
        item.product_name_snapshot,
        item.variant_name_snapshot,
        item.quantity,
        item.unit_cost,
        item.discount_amount,
        item.taxable_amount,
        item.cgst_amount,
        item.sgst_amount,
        item.igst_amount,
        item.line_total,
      ]
    );
  }
};

export const deletePurchaseInvoiceItems = async (companyId, invoiceId, client) => {
  await client.query(
    'DELETE FROM purchase_invoice_items WHERE company_id = $1 AND purchase_invoice_id = $2',
    [companyId, invoiceId]
  );
};

export const updatePurchaseInvoiceHeader = async (id, data, client) => {
  const fields = [
    'purchase_order_id',
    'goods_receipt_id',
    'supplier_invoice_number',
    'invoice_date',
    'due_date',
    'subtotal',
    'discount_amount',
    'taxable_amount',
    'cgst_amount',
    'sgst_amount',
    'igst_amount',
    'cess_amount',
    'freight_amount',
    'other_charges',
    'round_off',
    'grand_total',
    'notes',
  ];
  const updates = [];
  const values = [];
  let idx = 1;

  for (const f of fields) {
    if (data[f] !== undefined) {
      if (f === 'invoice_date' || f === 'due_date') {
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
    `UPDATE purchase_invoices SET ${updates.join(', ')} WHERE id = $${idx}`,
    values
  );
};

export const getInvoiceSettlementTotals = async (companyId, invoiceId, client) => {
  const allocRes = await client.query(
    `
      SELECT COALESCE(SUM(ppa.allocated_amount), 0)::NUMERIC(18,2) AS paid_amount
      FROM purchase_payment_allocations ppa
      JOIN purchase_payments pp
        ON ppa.company_id = pp.company_id AND ppa.purchase_payment_id = pp.id
      WHERE ppa.company_id = $1
        AND ppa.purchase_invoice_id = $2
        AND pp.status = 'posted'
    `,
    [companyId, invoiceId]
  );
  const retRes = await client.query(
    `
      SELECT COALESCE(SUM(grand_total), 0)::NUMERIC(18,2) AS returned_amount
      FROM purchase_returns
      WHERE company_id = $1
        AND purchase_invoice_id = $2
        AND status = 'posted'
        AND settlement_type = 'supplier_credit'
    `,
    [companyId, invoiceId]
  );
  return {
    paidAmount: Number(allocRes.rows[0]?.paid_amount || 0),
    returnedAmount: Number(retRes.rows[0]?.returned_amount || 0),
  };
};

export const hasLinkedReturns = async (companyId, invoiceId, client) => {
  const res = await client.query(
    `SELECT 1 FROM purchase_returns WHERE company_id = $1 AND purchase_invoice_id = $2 AND status <> 'cancelled' LIMIT 1`,
    [companyId, invoiceId]
  );
  return res.rowCount > 0;
};

export const deleteDraftInvoice = async (companyId, invoiceId, client) => {
  await deletePurchaseInvoiceItems(companyId, invoiceId, client);
  await client.query('DELETE FROM purchase_invoices WHERE company_id = $1 AND id = $2', [
    companyId,
    invoiceId,
  ]);
};
