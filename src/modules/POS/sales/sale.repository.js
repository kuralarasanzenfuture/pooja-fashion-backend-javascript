import { getDatabasePool } from '../../../database/connection.js';
import { SALE_SORT_FIELDS } from './sale.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SELECT_SALE_BASE = `
  SELECT
    s.*,
    b.branch_code,
    b.branch_name,
    pr.register_code,
    pr.register_name,
    prs.session_number,
    sl.location_code,
    sl.location_name,
    c.customer_code
  FROM sales s
  JOIN branches b ON s.company_id = b.company_id AND s.branch_id = b.id
  JOIN stock_locations sl ON s.company_id = sl.company_id AND s.stock_location_id = sl.id
  LEFT JOIN pos_registers pr ON s.company_id = pr.company_id AND s.pos_register_id = pr.id
  LEFT JOIN pos_register_sessions prs ON s.company_id = prs.company_id AND s.pos_session_id = prs.id
  LEFT JOIN customers c ON s.company_id = c.company_id AND s.customer_id = c.id
`;

const VALID_SORT_COLUMNS = {
  [SALE_SORT_FIELDS.ID]: 's.id',
  [SALE_SORT_FIELDS.SALE_NUMBER]: 's.sale_number',
  [SALE_SORT_FIELDS.INVOICE_NUMBER]: 's.invoice_number',
  [SALE_SORT_FIELDS.SALE_DATE]: 's.sale_date',
  [SALE_SORT_FIELDS.STATUS]: 's.status',
  [SALE_SORT_FIELDS.GRAND_TOTAL]: 's.grand_total',
  [SALE_SORT_FIELDS.DUE_AMOUNT]: 's.due_amount',
  [SALE_SORT_FIELDS.CREATED_AT]: 's.created_at',
};

const buildWhere = (filters = {}) => {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`s.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  const branchId = filters.branch_id || filters.branchId;
  if (branchId) {
    conditions.push(`s.branch_id = $${idx++}`);
    values.push(branchId);
  }
  if (filters.pos_register_id) {
    conditions.push(`s.pos_register_id = $${idx++}`);
    values.push(filters.pos_register_id);
  }
  if (filters.pos_session_id) {
    conditions.push(`s.pos_session_id = $${idx++}`);
    values.push(filters.pos_session_id);
  }
  if (filters.stock_location_id) {
    conditions.push(`s.stock_location_id = $${idx++}`);
    values.push(filters.stock_location_id);
  }
  if (filters.customer_id) {
    conditions.push(`s.customer_id = $${idx++}`);
    values.push(filters.customer_id);
  }
  if (filters.sale_type) {
    conditions.push(`s.sale_type = $${idx++}`);
    values.push(filters.sale_type);
  }
  if (filters.status) {
    conditions.push(`s.status = $${idx++}`);
    values.push(filters.status);
  }
  if (filters.from_date) {
    conditions.push(`s.sale_date >= $${idx++}::TIMESTAMPTZ`);
    values.push(filters.from_date);
  }
  if (filters.to_date) {
    conditions.push(`s.sale_date <= $${idx++}::TIMESTAMPTZ`);
    values.push(filters.to_date);
  }
  if (filters.search && String(filters.search).trim()) {
    const term = `%${String(filters.search).trim()}%`;
    conditions.push(`(
      s.sale_number ILIKE $${idx}
      OR COALESCE(s.invoice_number, '') ILIKE $${idx}
      OR COALESCE(s.customer_name_snapshot, '') ILIKE $${idx}
      OR COALESCE(s.customer_phone_snapshot, '') ILIKE $${idx}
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

export const lookupCatalogForPos = async (
  { company_id, stock_location_id = null, q, price_type = 'RETAIL', limit = 20 },
  db = null
) => {
  const client = db || getPool();
  const term = String(q).trim();
  const likeTerm = `%${term}%`;

  const res = await client.query(
    `
      SELECT
        pv.id AS variant_id,
        pv.product_id,
        pv.variant_code,
        pv.variant_name,
        p.product_code,
        p.product_name,
        p.default_unit_id AS unit_id,
        u.unit_code,
        u.unit_name,
        p.track_stock,
        p.allow_negative_stock,
        (
          SELECT pvi.sku
          FROM product_variant_items pvi
          WHERE pvi.variant_id = pv.id AND pvi.company_id = pv.company_id
          ORDER BY pvi.is_default DESC, pvi.id ASC
          LIMIT 1
        ) AS sku,
        (
          SELECT pb.barcode
          FROM product_barcodes pb
          WHERE pb.variant_id = pv.id AND pb.company_id = pv.company_id AND pb.is_active = TRUE
          ORDER BY CASE WHEN LOWER(pb.barcode) = LOWER($2) THEN 0 ELSE 1 END, pb.is_primary DESC, pb.id ASC
          LIMIT 1
        ) AS barcode,
        (
          SELECT pp.selling_price
          FROM product_prices pp
          WHERE pp.variant_id = pv.id AND pp.company_id = pv.company_id
            AND pp.is_active = TRUE AND pp.price_type = $4
          ORDER BY pp.effective_from DESC, pp.id DESC
          LIMIT 1
        ) AS selling_price,
        (
          SELECT pp.mrp
          FROM product_prices pp
          WHERE pp.variant_id = pv.id AND pp.company_id = pv.company_id
            AND pp.is_active = TRUE AND pp.price_type = $4
          ORDER BY pp.effective_from DESC, pp.id DESC
          LIMIT 1
        ) AS mrp,
        (
          SELECT pp.cost_price
          FROM product_prices pp
          WHERE pp.variant_id = pv.id AND pp.company_id = pv.company_id
            AND pp.is_active = TRUE AND pp.price_type = $4
          ORDER BY pp.effective_from DESC, pp.id DESC
          LIMIT 1
        ) AS cost_price,
        COALESCE(t.rate, 0) AS tax_rate,
        COALESCE(t.cgst_rate, 0) AS cgst_rate,
        COALESCE(t.sgst_rate, 0) AS sgst_rate,
        COALESCE(t.igst_rate, 0) AS igst_rate,
        COALESCE(t.is_inclusive, FALSE) AS tax_inclusive,
        COALESCE(sb.quantity_on_hand, 0) AS quantity_on_hand,
        COALESCE(sb.quantity_reserved, 0) AS quantity_reserved,
        COALESCE(sb.available_quantity, 0) AS available_quantity,
        COALESCE(sb.average_cost, 0) AS average_cost
      FROM product_variants pv
      JOIN products p ON pv.product_id = p.id AND pv.company_id = p.company_id
      JOIN units u ON p.default_unit_id = u.id
      LEFT JOIN product_taxes pt
        ON pt.company_id = pv.company_id
       AND pt.product_id = p.id
       AND (pt.variant_id = pv.id OR pt.variant_id IS NULL)
       AND pt.is_primary = TRUE
       AND pt.is_active = TRUE
      LEFT JOIN taxes t ON pt.tax_id = t.id AND t.is_active = TRUE
      LEFT JOIN stock_balances sb
        ON sb.company_id = pv.company_id
       AND sb.variant_id = pv.id
       AND ($5::BIGINT IS NOT NULL AND sb.stock_location_id = $5)
      WHERE pv.company_id = $1
        AND pv.is_active = TRUE
        AND p.is_active = TRUE
        AND (
          EXISTS (
            SELECT 1 FROM product_barcodes pb2
            WHERE pb2.variant_id = pv.id AND pb2.company_id = pv.company_id
              AND pb2.is_active = TRUE AND pb2.barcode ILIKE $3
          )
          OR EXISTS (
            SELECT 1 FROM product_variant_items pvi2
            WHERE pvi2.variant_id = pv.id AND pvi2.company_id = pv.company_id
              AND pvi2.sku ILIKE $3
          )
          OR p.product_code ILIKE $3
          OR p.product_name ILIKE $3
          OR COALESCE(pv.variant_name, '') ILIKE $3
          OR COALESCE(pv.variant_code, '') ILIKE $3
        )
      ORDER BY
        CASE WHEN EXISTS (
          SELECT 1 FROM product_barcodes pb3
          WHERE pb3.variant_id = pv.id AND pb3.company_id = pv.company_id
            AND LOWER(pb3.barcode) = LOWER($2)
        ) THEN 0 ELSE 1 END,
        p.product_name ASC,
        pv.id ASC
      LIMIT $6
    `,
    [company_id, term, likeTerm, price_type, stock_location_id, limit]
  );
  return res.rows;
};

export const resolveCatalogLineForVariant = async (
  client,
  { companyId, stockLocationId, variantId = null, barcode = null, sku = null }
) => {
  let resolvedVariantId = variantId;

  if (!resolvedVariantId && barcode) {
    const bRes = await client.query(
      `
        SELECT pb.variant_id, pb.barcode, pvi.sku
        FROM product_barcodes pb
        LEFT JOIN product_variant_items pvi ON pb.variant_item_id = pvi.id
        WHERE pb.company_id = $1 AND LOWER(pb.barcode) = LOWER($2) AND pb.is_active = TRUE
        LIMIT 1
      `,
      [companyId, barcode]
    );
    if (bRes.rowCount > 0) {
      resolvedVariantId = bRes.rows[0].variant_id;
    }
  }

  if (!resolvedVariantId && sku) {
    const sRes = await client.query(
      `
        SELECT variant_id, sku
        FROM product_variant_items
        WHERE company_id = $1 AND LOWER(sku) = LOWER($2) AND is_active = TRUE
        LIMIT 1
      `,
      [companyId, sku]
    );
    if (sRes.rowCount > 0) {
      resolvedVariantId = sRes.rows[0].variant_id;
    }
  }

  if (!resolvedVariantId) return null;

  const res = await client.query(
    `
      SELECT
        pv.id AS variant_id,
        pv.company_id,
        pv.product_id,
        pv.variant_code,
        pv.variant_name,
        p.product_code,
        p.product_name,
        p.default_unit_id,
        p.track_stock,
        p.allow_negative_stock,
        (
          SELECT pvi.sku FROM product_variant_items pvi
          WHERE pvi.variant_id = pv.id AND pvi.company_id = pv.company_id
          ORDER BY pvi.is_default DESC, pvi.id ASC LIMIT 1
        ) AS default_sku,
        (
          SELECT pb.barcode FROM product_barcodes pb
          WHERE pb.variant_id = pv.id AND pb.company_id = pv.company_id AND pb.is_active = TRUE
          ORDER BY pb.is_primary DESC, pb.id ASC LIMIT 1
        ) AS default_barcode,
        (
          SELECT pp.selling_price FROM product_prices pp
          WHERE pp.variant_id = pv.id AND pp.company_id = pv.company_id
            AND pp.is_active = TRUE AND pp.price_type = 'RETAIL'
          ORDER BY pp.effective_from DESC, pp.id DESC LIMIT 1
        ) AS retail_selling_price,
        (
          SELECT pp.cost_price FROM product_prices pp
          WHERE pp.variant_id = pv.id AND pp.company_id = pv.company_id
            AND pp.is_active = TRUE AND pp.price_type = 'RETAIL'
          ORDER BY pp.effective_from DESC, pp.id DESC LIMIT 1
        ) AS retail_cost_price,
        (
          SELECT t.cgst_rate FROM product_taxes pt
          JOIN taxes t ON pt.tax_id = t.id
          WHERE pt.company_id = pv.company_id AND pt.product_id = p.id
            AND (pt.variant_id = pv.id OR pt.variant_id IS NULL)
            AND pt.is_active = TRUE AND t.is_active = TRUE
          ORDER BY CASE WHEN pt.variant_id = pv.id THEN 0 ELSE 1 END, pt.is_primary DESC, pt.id ASC LIMIT 1
        ) AS default_cgst_rate,
        (
          SELECT t.sgst_rate FROM product_taxes pt
          JOIN taxes t ON pt.tax_id = t.id
          WHERE pt.company_id = pv.company_id AND pt.product_id = p.id
            AND (pt.variant_id = pv.id OR pt.variant_id IS NULL)
            AND pt.is_active = TRUE AND t.is_active = TRUE
          ORDER BY CASE WHEN pt.variant_id = pv.id THEN 0 ELSE 1 END, pt.is_primary DESC, pt.id ASC LIMIT 1
        ) AS default_sgst_rate,
        (
          SELECT t.igst_rate FROM product_taxes pt
          JOIN taxes t ON pt.tax_id = t.id
          WHERE pt.company_id = pv.company_id AND pt.product_id = p.id
            AND (pt.variant_id = pv.id OR pt.variant_id IS NULL)
            AND pt.is_active = TRUE AND t.is_active = TRUE
          ORDER BY CASE WHEN pt.variant_id = pv.id THEN 0 ELSE 1 END, pt.is_primary DESC, pt.id ASC LIMIT 1
        ) AS default_igst_rate,
        (
          SELECT sb.average_cost FROM stock_balances sb
          WHERE sb.company_id = pv.company_id AND sb.stock_location_id = $2 AND sb.variant_id = pv.id
          LIMIT 1
        ) AS location_avg_cost
      FROM product_variants pv
      JOIN products p ON pv.product_id = p.id
      WHERE pv.id = $1 AND pv.company_id = $3
    `,
    [resolvedVariantId, stockLocationId, companyId]
  );

  return res.rows[0] || null;
};

export const findSales = async (filters = {}) => {
  const pool = getPool();
  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const offset = (page - 1) * limit;

  const { whereClause, values, nextIdx } = buildWhere(filters);
  const countRes = await pool.query(`SELECT COUNT(*)::INT AS total FROM sales s ${whereClause}`, values);
  const total = Number(countRes.rows[0]?.total || 0);

  const sortCol = VALID_SORT_COLUMNS[filters.sortBy || filters.sort_by] || 's.sale_date';
  const order = String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

  const res = await pool.query(
    `
      ${SELECT_SALE_BASE}
      ${whereClause}
      ORDER BY ${sortCol} ${order}, s.id DESC
      LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
    `,
    [...values, limit, offset]
  );

  return { rows: res.rows, total, page, limit };
};

export const findSaleById = async (id, db = null) => {
  const client = db || getPool();
  const res = await client.query(`${SELECT_SALE_BASE} WHERE s.id = $1`, [id]);
  return res.rows[0] || null;
};

export const findSaleByNumber = async (companyId, numberValue, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      ${SELECT_SALE_BASE}
      WHERE s.company_id = $1
        AND (LOWER(s.sale_number) = LOWER($2) OR LOWER(COALESCE(s.invoice_number, '')) = LOWER($2))
      LIMIT 1
    `,
    [companyId, numberValue]
  );
  return res.rows[0] || null;
};

export const lockSaleById = async (id, client) => {
  const res = await client.query(`SELECT * FROM sales WHERE id = $1 FOR UPDATE`, [id]);
  return res.rows[0] || null;
};

export const findSaleItems = async (companyId, saleId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT
        si.*,
        u.unit_code,
        u.unit_name,
        COALESCE((
          SELECT SUM(sri.return_quantity)
          FROM sales_return_items sri
          JOIN sales_returns sr ON sri.company_id = sr.company_id AND sri.sales_return_id = sr.id
          WHERE sri.company_id = si.company_id
            AND sri.original_sale_item_id = si.id
            AND sr.status = 'posted'
        ), 0)::NUMERIC(18,3) AS returned_quantity
      FROM sales_items si
      LEFT JOIN units u ON si.unit_id = u.id
      WHERE si.company_id = $1 AND si.sale_id = $2
      ORDER BY si.id ASC
    `,
    [companyId, saleId]
  );
  return res.rows;
};

export const findSalePayments = async (companyId, saleId, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT
        sp.*,
        pm.method_code,
        pm.method_name,
        pm.method_type
      FROM sales_payments sp
      JOIN payment_methods pm ON sp.company_id = pm.company_id AND sp.payment_method_id = pm.id
      WHERE sp.company_id = $1 AND sp.sale_id = $2
      ORDER BY sp.payment_date ASC, sp.id ASC
    `,
    [companyId, saleId]
  );
  return res.rows;
};

export const existsBySaleNumber = async (companyId, branchId, saleNumber, excludeId = null, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM sales
      WHERE company_id = $1 AND branch_id = $2 AND LOWER(sale_number) = LOWER($3)
      ${excludeId ? 'AND id <> $4' : ''}
    `,
    excludeId ? [companyId, branchId, saleNumber, excludeId] : [companyId, branchId, saleNumber]
  );
  return res.rowCount > 0;
};

export const existsByInvoiceNumber = async (companyId, branchId, invoiceNumber, excludeId = null, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `
      SELECT id FROM sales
      WHERE company_id = $1 AND branch_id = $2 AND LOWER(invoice_number) = LOWER($3)
      ${excludeId ? 'AND id <> $4' : ''}
    `,
    excludeId ? [companyId, branchId, invoiceNumber, excludeId] : [companyId, branchId, invoiceNumber]
  );
  return res.rowCount > 0;
};

export const createSaleHeader = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO sales (
        company_id, branch_id, pos_register_id, pos_session_id, stock_location_id,
        customer_id, sale_number, invoice_number, sale_type, sale_date, status,
        customer_name_snapshot, customer_phone_snapshot,
        item_count, total_quantity, subtotal, item_discount_amount, bill_discount_amount,
        taxable_amount, cgst_amount, sgst_amount, igst_amount, cess_amount,
        round_off, grand_total, paid_amount, due_amount, notes, created_by
      )
      VALUES (
        $1, $2, $3, $4, $5,
        $6, $7, $8, $9, COALESCE($10::TIMESTAMPTZ, NOW()), $11,
        $12, $13,
        $14, $15, $16, $17, $18,
        $19, $20, $21, $22, $23,
        $24, $25, $26, $27, $28, $29
      )
      RETURNING id
    `,
    [
      data.company_id,
      data.branch_id,
      data.pos_register_id ?? null,
      data.pos_session_id ?? null,
      data.stock_location_id,
      data.customer_id ?? null,
      data.sale_number,
      data.invoice_number ?? null,
      data.sale_type,
      data.sale_date ?? null,
      data.status,
      data.customer_name_snapshot ?? 'Walk-in Customer',
      data.customer_phone_snapshot ?? null,
      data.item_count,
      data.total_quantity,
      data.subtotal,
      data.item_discount_amount,
      data.bill_discount_amount,
      data.taxable_amount,
      data.cgst_amount,
      data.sgst_amount,
      data.igst_amount,
      data.cess_amount,
      data.round_off,
      data.grand_total,
      data.paid_amount ?? 0,
      data.due_amount ?? 0,
      data.notes ?? null,
      data.created_by ?? null,
    ]
  );
  return res.rows[0].id;
};

export const updateSaleHeader = async (id, data, client) => {
  const fields = [
    'pos_register_id',
    'pos_session_id',
    'stock_location_id',
    'customer_id',
    'invoice_number',
    'sale_type',
    'sale_date',
    'status',
    'customer_name_snapshot',
    'customer_phone_snapshot',
    'item_count',
    'total_quantity',
    'subtotal',
    'item_discount_amount',
    'bill_discount_amount',
    'taxable_amount',
    'cgst_amount',
    'sgst_amount',
    'igst_amount',
    'cess_amount',
    'round_off',
    'grand_total',
    'paid_amount',
    'due_amount',
    'notes',
    'posted_by',
    'posted_at',
    'cancelled_by',
    'cancelled_at',
    'cancellation_reason',
  ];
  const updates = [];
  const values = [];
  let idx = 1;
  for (const field of fields) {
    if (data[field] !== undefined) {
      updates.push(`${field} = $${idx++}`);
      values.push(data[field]);
    }
  }
  if (updates.length === 0) return;
  updates.push('updated_at = NOW()');
  values.push(id);
  await client.query(`UPDATE sales SET ${updates.join(', ')} WHERE id = $${idx}`, values);
};

export const replaceSaleItems = async (companyId, saleId, items = [], client) => {
  await client.query(`DELETE FROM sales_items WHERE company_id = $1 AND sale_id = $2`, [companyId, saleId]);
  const inserted = [];
  for (const item of items) {
    const res = await client.query(
      `
        INSERT INTO sales_items (
          company_id, sale_id, product_id, variant_id, unit_id,
          sku_snapshot, barcode_snapshot, product_name_snapshot, variant_name_snapshot,
          quantity, unit_price, unit_cost, gross_amount, discount_amount,
          taxable_amount, cgst_rate, cgst_amount, sgst_rate, sgst_amount,
          igst_rate, igst_amount, line_total
        )
        VALUES (
          $1, $2, $3, $4, $5,
          $6, $7, $8, $9,
          $10, $11, $12, $13, $14,
          $15, $16, $17, $18, $19,
          $20, $21, $22
        )
        RETURNING *
      `,
      [
        companyId,
        saleId,
        item.product_id,
        item.variant_id,
        item.unit_id,
        item.sku_snapshot ?? null,
        item.barcode_snapshot ?? null,
        item.product_name_snapshot,
        item.variant_name_snapshot ?? null,
        item.quantity,
        item.unit_price,
        item.unit_cost,
        item.gross_amount,
        item.discount_amount,
        item.taxable_amount,
        item.cgst_rate,
        item.cgst_amount,
        item.sgst_rate,
        item.sgst_amount,
        item.igst_rate,
        item.igst_amount,
        item.line_total,
      ]
    );
    inserted.push(res.rows[0]);
  }
  return inserted;
};

export const deleteSalePaymentsBySale = async (companyId, saleId, client) => {
  await client.query(`DELETE FROM sales_payments WHERE company_id = $1 AND sale_id = $2`, [companyId, saleId]);
};

export const existsByPaymentNumber = async (companyId, paymentNumber, db = null) => {
  const client = db || getPool();
  const res = await client.query(
    `SELECT id FROM sales_payments WHERE company_id = $1 AND LOWER(payment_number) = LOWER($2)`,
    [companyId, paymentNumber]
  );
  return res.rowCount > 0;
};

export const insertSalePayment = async (data, client) => {
  const res = await client.query(
    `
      INSERT INTO sales_payments (
        company_id, branch_id, sale_id, pos_session_id, payment_method_id,
        payment_number, payment_date, amount, reference_number, status, notes, created_by
      )
      VALUES (
        $1, $2, $3, $4, $5,
        $6, COALESCE($7::TIMESTAMPTZ, NOW()), $8, $9, $10, $11, $12
      )
      RETURNING *
    `,
    [
      data.company_id,
      data.branch_id,
      data.sale_id,
      data.pos_session_id ?? null,
      data.payment_method_id,
      data.payment_number,
      data.payment_date ?? null,
      data.amount,
      data.reference_number ?? null,
      data.status ?? 'posted',
      data.notes ?? null,
      data.created_by ?? null,
    ]
  );
  return res.rows[0];
};

export const cancelSalePaymentsBySale = async (companyId, saleId, client) => {
  await client.query(
    `UPDATE sales_payments SET status = 'cancelled' WHERE company_id = $1 AND sale_id = $2 AND status = 'posted'`,
    [companyId, saleId]
  );
};

export const hasActiveReturnsOrAllocations = async (companyId, saleId, client) => {
  const res = await client.query(
    `
      SELECT (
        EXISTS (SELECT 1 FROM sales_returns WHERE company_id = $1 AND original_sale_id = $2 AND status <> 'cancelled')
        OR EXISTS (SELECT 1 FROM customer_receipt_allocations WHERE company_id = $1 AND sales_id = $2)
      ) AS blocked
    `,
    [companyId, saleId]
  );
  return Boolean(res.rows[0]?.blocked);
};

export const getSaleStats = async (companyId = null, branchId = null) => {
  const pool = getPool();
  const conditions = [];
  const values = [];
  let idx = 1;
  if (companyId !== null && companyId !== undefined) {
    conditions.push(`company_id = $${idx++}`);
    values.push(companyId);
  }
  if (branchId) {
    conditions.push(`branch_id = $${idx++}`);
    values.push(branchId);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const res = await pool.query(
    `
      SELECT
        COUNT(*)::INT AS total_sales,
        COUNT(*) FILTER (WHERE status = 'draft')::INT AS draft_count,
        COUNT(*) FILTER (WHERE status = 'held')::INT AS held_count,
        COUNT(*) FILTER (WHERE status = 'posted')::INT AS posted_count,
        COUNT(*) FILTER (WHERE status = 'partially_returned')::INT AS partially_returned_count,
        COUNT(*) FILTER (WHERE status = 'returned')::INT AS returned_count,
        COUNT(*) FILTER (WHERE status = 'cancelled')::INT AS cancelled_count,
        COALESCE(SUM(grand_total) FILTER (WHERE status IN ('posted', 'partially_returned', 'returned')), 0)::NUMERIC(18,2) AS total_billed_amount,
        COALESCE(SUM(paid_amount) FILTER (WHERE status IN ('posted', 'partially_returned', 'returned')), 0)::NUMERIC(18,2) AS total_collected_amount,
        COALESCE(SUM(due_amount) FILTER (WHERE status IN ('posted', 'partially_returned', 'returned')), 0)::NUMERIC(18,2) AS total_due_amount
      FROM sales
      ${where}
    `,
    values
  );
  return res.rows[0] || {};
};
