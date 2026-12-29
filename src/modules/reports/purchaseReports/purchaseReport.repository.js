import { getDatabasePool } from '../../../database/connection.js';
import {
  FINALIZED_PURCHASE_INVOICE_STATUSES,
  FINALIZED_PURCHASE_ORDER_STATUSES,
} from '../shared/reports.types.js';
import { buildScopeSql } from '../shared/reports.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const PI_STATUS_SQL = `(${FINALIZED_PURCHASE_INVOICE_STATUSES.map((s) => `'${s}'`).join(', ')})`;
const PO_STATUS_SQL = `(${FINALIZED_PURCHASE_ORDER_STATUSES.map((s) => `'${s}'`).join(', ')})`;

export const fetchPurchaseSummaryReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: piScope, values: baseVals, nextIdx } = buildScopeSql('pi', filters, 3);
  const poScope = buildScopeSql('po', filters, 3).scopeSql;
  const grnScope = buildScopeSql('gr', filters, 3).scopeSql;
  const prScope = buildScopeSql('pr', filters, 3).scopeSql;
  const ppScope = buildScopeSql('pp', filters, 3).scopeSql;

  const baseParams = [filters.from_date, filters.to_date, ...baseVals];

  const [kpiRes, dailyRes] = await Promise.all([
    client.query(
      `
        SELECT
          (SELECT COUNT(*)::INT FROM purchase_orders po
            WHERE ${poScope} AND po.order_status IN ${PO_STATUS_SQL}
              AND ($1::DATE IS NULL OR po.order_date >= $1::DATE)
              AND ($2::DATE IS NULL OR po.order_date <= $2::DATE)) AS total_po_count,
          (SELECT COALESCE(SUM(po.grand_total), 0)::NUMERIC(18,2) FROM purchase_orders po
            WHERE ${poScope} AND po.order_status IN ${PO_STATUS_SQL}
              AND ($1::DATE IS NULL OR po.order_date >= $1::DATE)
              AND ($2::DATE IS NULL OR po.order_date <= $2::DATE)) AS total_po_amount,
          (SELECT COUNT(*)::INT FROM goods_receipts gr
            WHERE ${grnScope} AND gr.status = 'posted'
              AND ($1::DATE IS NULL OR gr.receipt_date >= $1::DATE)
              AND ($2::DATE IS NULL OR gr.receipt_date <= $2::DATE)) AS grn_count,
          (SELECT COUNT(*)::INT FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND ($1::DATE IS NULL OR pi.invoice_date >= $1::DATE)
              AND ($2::DATE IS NULL OR pi.invoice_date <= $2::DATE)) AS total_invoices,
          (SELECT COALESCE(SUM(pi.subtotal), 0)::NUMERIC(18,2) FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND ($1::DATE IS NULL OR pi.invoice_date >= $1::DATE)
              AND ($2::DATE IS NULL OR pi.invoice_date <= $2::DATE)) AS subtotal,
          (SELECT COALESCE(SUM(pi.discount_amount), 0)::NUMERIC(18,2) FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND ($1::DATE IS NULL OR pi.invoice_date >= $1::DATE)
              AND ($2::DATE IS NULL OR pi.invoice_date <= $2::DATE)) AS discount_amount,
          (SELECT COALESCE(SUM(pi.taxable_amount), 0)::NUMERIC(18,2) FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND ($1::DATE IS NULL OR pi.invoice_date >= $1::DATE)
              AND ($2::DATE IS NULL OR pi.invoice_date <= $2::DATE)) AS taxable_amount,
          (SELECT COALESCE(SUM(pi.cgst_amount + pi.sgst_amount + pi.igst_amount + pi.cess_amount), 0)::NUMERIC(18,2) FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND ($1::DATE IS NULL OR pi.invoice_date >= $1::DATE)
              AND ($2::DATE IS NULL OR pi.invoice_date <= $2::DATE)) AS tax_amount,
          (SELECT COALESCE(SUM(pi.freight_amount + pi.other_charges), 0)::NUMERIC(18,2) FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND ($1::DATE IS NULL OR pi.invoice_date >= $1::DATE)
              AND ($2::DATE IS NULL OR pi.invoice_date <= $2::DATE)) AS freight_and_charges,
          (SELECT COALESCE(SUM(pi.grand_total), 0)::NUMERIC(18,2) FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND ($1::DATE IS NULL OR pi.invoice_date >= $1::DATE)
              AND ($2::DATE IS NULL OR pi.invoice_date <= $2::DATE)) AS gross_purchases,
          (SELECT COALESCE(SUM(pr.grand_total), 0)::NUMERIC(18,2) FROM purchase_returns pr
            WHERE ${prScope} AND pr.status = 'posted'
              AND ($1::DATE IS NULL OR pr.return_date >= $1::DATE)
              AND ($2::DATE IS NULL OR pr.return_date <= $2::DATE)) AS returns_amount,
          (SELECT COALESCE(SUM(pp.amount), 0)::NUMERIC(18,2) FROM purchase_payments pp
            WHERE ${ppScope} AND pp.status = 'posted'
              AND ($1::DATE IS NULL OR pp.payment_date >= $1::DATE)
              AND ($2::DATE IS NULL OR pp.payment_date <= $2::DATE)) AS total_paid
      `,
      baseParams
    ),
    client.query(
      `
        SELECT
          pi.invoice_date AS report_date,
          COUNT(*)::INT AS invoice_count,
          COALESCE(SUM(pi.taxable_amount), 0)::NUMERIC(18,2) AS taxable_amount,
          COALESCE(SUM(pi.cgst_amount + pi.sgst_amount + pi.igst_amount + pi.cess_amount), 0)::NUMERIC(18,2) AS tax_amount,
          COALESCE(SUM(pi.grand_total), 0)::NUMERIC(18,2) AS gross_purchases
        FROM purchase_invoices pi
        WHERE ${piScope}
          AND pi.status IN ${PI_STATUS_SQL}
          AND ($1::DATE IS NULL OR pi.invoice_date >= $1::DATE)
          AND ($2::DATE IS NULL OR pi.invoice_date <= $2::DATE)
        GROUP BY pi.invoice_date
        ORDER BY pi.invoice_date DESC
        LIMIT $${nextIdx} OFFSET $${nextIdx + 1}
      `,
      [...baseParams, filters.limit, filters.offset]
    ),
  ]);

  const summary = kpiRes.rows[0] || {};
  return {
    summary,
    rows: dailyRes.rows,
  };
};

export const fetchPurchaseBySupplierReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: piScope, values: baseVals, nextIdx } = buildScopeSql('pi', filters, 3);
  const prScope = buildScopeSql('pr', filters, 3).scopeSql;
  const ppScope = buildScopeSql('pp', filters, 3).scopeSql;

  const extraConds = [];
  const extraVals = [];
  let idx = nextIdx;
  if (filters.supplier_id) {
    extraConds.push(`sup.id = $${idx++}`);
    extraVals.push(filters.supplier_id);
  }
  if (filters.search) {
    extraConds.push(`(sup.supplier_name ILIKE $${idx} OR sup.supplier_code ILIKE $${idx} OR COALESCE(sup.gstin, '') ILIKE $${idx})`);
    extraVals.push(`%${filters.search}%`);
    idx++;
  }
  const extraSql = extraConds.length ? `WHERE ${extraConds.join(' AND ')}` : '';
  const allParams = [filters.from_date, filters.to_date, ...baseVals, ...extraVals];

  const baseCte = `
    WITH pi_agg AS (
      SELECT
        pi.supplier_id,
        COUNT(*)::INT AS invoice_count,
        COALESCE(SUM(pi.subtotal), 0)::NUMERIC(18,2) AS subtotal,
        COALESCE(SUM(pi.discount_amount), 0)::NUMERIC(18,2) AS discount_amount,
        COALESCE(SUM(pi.taxable_amount), 0)::NUMERIC(18,2) AS taxable_amount,
        COALESCE(SUM(pi.cgst_amount + pi.sgst_amount + pi.igst_amount + pi.cess_amount), 0)::NUMERIC(18,2) AS tax_amount,
        COALESCE(SUM(pi.grand_total), 0)::NUMERIC(18,2) AS gross_purchases,
        MAX(pi.invoice_date) AS last_purchase_date
      FROM purchase_invoices pi
      WHERE ${piScope}
        AND pi.status IN ${PI_STATUS_SQL}
        AND ($1::DATE IS NULL OR pi.invoice_date >= $1::DATE)
        AND ($2::DATE IS NULL OR pi.invoice_date <= $2::DATE)
      GROUP BY pi.supplier_id
    ),
    pr_agg AS (
      SELECT
        pr.supplier_id,
        COUNT(*)::INT AS return_count,
        COALESCE(SUM(pr.grand_total), 0)::NUMERIC(18,2) AS returns_amount
      FROM purchase_returns pr
      WHERE ${prScope}
        AND pr.status = 'posted'
        AND ($1::DATE IS NULL OR pr.return_date >= $1::DATE)
        AND ($2::DATE IS NULL OR pr.return_date <= $2::DATE)
      GROUP BY pr.supplier_id
    ),
    pp_agg AS (
      SELECT
        pp.supplier_id,
        COALESCE(SUM(pp.amount), 0)::NUMERIC(18,2) AS paid_amount
      FROM purchase_payments pp
      WHERE ${ppScope}
        AND pp.status = 'posted'
        AND ($1::DATE IS NULL OR pp.payment_date >= $1::DATE)
        AND ($2::DATE IS NULL OR pp.payment_date <= $2::DATE)
      GROUP BY pp.supplier_id
    ),
    combined AS (
      SELECT
        sup.id AS supplier_id,
        sup.supplier_code,
        sup.supplier_name,
        sup.gstin,
        COALESCE(pia.invoice_count, 0)::INT AS invoice_count,
        COALESCE(pia.subtotal, 0)::NUMERIC(18,2) AS subtotal,
        COALESCE(pia.discount_amount, 0)::NUMERIC(18,2) AS discount_amount,
        COALESCE(pia.taxable_amount, 0)::NUMERIC(18,2) AS taxable_amount,
        COALESCE(pia.tax_amount, 0)::NUMERIC(18,2) AS tax_amount,
        COALESCE(pia.gross_purchases, 0)::NUMERIC(18,2) AS gross_purchases,
        COALESCE(pra.return_count, 0)::INT AS return_count,
        COALESCE(pra.returns_amount, 0)::NUMERIC(18,2) AS returns_amount,
        (COALESCE(pia.gross_purchases, 0) - COALESCE(pra.returns_amount, 0))::NUMERIC(18,2) AS net_purchases,
        COALESCE(ppa.paid_amount, 0)::NUMERIC(18,2) AS paid_amount,
        pia.last_purchase_date
      FROM suppliers sup
      JOIN pi_agg pia ON pia.supplier_id = sup.id
      LEFT JOIN pr_agg pra ON pra.supplier_id = sup.id
      LEFT JOIN pp_agg ppa ON ppa.supplier_id = sup.id
      ${extraSql}
    )
  `;

  const [countRes, rowsRes] = await Promise.all([
    client.query(
      `${baseCte}
       SELECT COUNT(*)::INT AS total_suppliers,
              COALESCE(SUM(gross_purchases), 0)::NUMERIC(18,2) AS total_gross_purchases,
              COALESCE(SUM(returns_amount), 0)::NUMERIC(18,2) AS total_returns_amount,
              COALESCE(SUM(net_purchases), 0)::NUMERIC(18,2) AS total_net_purchases,
              COALESCE(SUM(paid_amount), 0)::NUMERIC(18,2) AS total_paid_amount
       FROM combined`,
      allParams
    ),
    client.query(
      `${baseCte}
       SELECT * FROM combined
       ORDER BY net_purchases DESC, gross_purchases DESC
       LIMIT $${allParams.length + 1} OFFSET $${allParams.length + 2}`,
      [...allParams, filters.limit, filters.offset]
    ),
  ]);

  const summary = countRes.rows[0] || {};
  return { rows: rowsRes.rows, total: Number(summary.total_suppliers || 0), summary };
};

export const fetchPurchaseByProductReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: piScope, values: baseVals, nextIdx } = buildScopeSql('pi', filters, 3);
  const extraConds = [];
  const extraVals = [];
  let idx = nextIdx;

  if (filters.category_id) {
    extraConds.push(`p.category_id = $${idx++}`);
    extraVals.push(filters.category_id);
  }
  if (filters.brand_id) {
    extraConds.push(`p.brand_id = $${idx++}`);
    extraVals.push(filters.brand_id);
  }
  if (filters.product_id) {
    extraConds.push(`p.id = $${idx++}`);
    extraVals.push(filters.product_id);
  }
  if (filters.search) {
    extraConds.push(`(p.product_name ILIKE $${idx} OR p.product_code ILIKE $${idx})`);
    extraVals.push(`%${filters.search}%`);
    idx++;
  }
  const extraSql = extraConds.length ? `AND ${extraConds.join(' AND ')}` : '';
  const allParams = [filters.from_date, filters.to_date, ...baseVals, ...extraVals];

  const baseCte = `
    WITH agg AS (
      SELECT
        p.id AS product_id,
        p.product_code,
        p.product_name,
        c.category_name,
        br.brand_name,
        u.unit_code,
        COUNT(DISTINCT pi.id)::INT AS invoice_count,
        COALESCE(SUM(pii.quantity), 0)::NUMERIC(18,3) AS quantity_purchased,
        COALESCE(AVG(pii.unit_cost), 0)::NUMERIC(18,2) AS average_unit_cost,
        COALESCE(SUM(pii.discount_amount), 0)::NUMERIC(18,2) AS discount_amount,
        COALESCE(SUM(pii.taxable_amount), 0)::NUMERIC(18,2) AS taxable_amount,
        COALESCE(SUM(pii.cgst_amount + pii.sgst_amount + pii.igst_amount), 0)::NUMERIC(18,2) AS tax_amount,
        COALESCE(SUM(pii.line_total), 0)::NUMERIC(18,2) AS total_amount
      FROM purchase_invoice_items pii
      JOIN purchase_invoices pi ON pi.company_id = pii.company_id AND pi.id = pii.purchase_invoice_id
      JOIN products p ON p.company_id = pii.company_id AND p.id = pii.product_id
      LEFT JOIN categories c ON c.company_id = p.company_id AND c.id = p.category_id
      LEFT JOIN brands br ON br.company_id = p.company_id AND br.id = p.brand_id
      LEFT JOIN units u ON u.id = pii.unit_id
      WHERE ${piScope}
        AND pi.status IN ${PI_STATUS_SQL}
        AND ($1::DATE IS NULL OR pi.invoice_date >= $1::DATE)
        AND ($2::DATE IS NULL OR pi.invoice_date <= $2::DATE)
        ${extraSql}
      GROUP BY p.id, p.product_code, p.product_name, c.category_name, br.brand_name, u.unit_code
    )
  `;

  const [summaryRes, rowsRes] = await Promise.all([
    client.query(
      `${baseCte}
       SELECT COUNT(*)::INT AS total_products,
              COALESCE(SUM(quantity_purchased), 0)::NUMERIC(18,3) AS total_quantity,
              COALESCE(SUM(taxable_amount), 0)::NUMERIC(18,2) AS total_taxable,
              COALESCE(SUM(tax_amount), 0)::NUMERIC(18,2) AS total_tax,
              COALESCE(SUM(total_amount), 0)::NUMERIC(18,2) AS total_amount
       FROM agg`,
      allParams
    ),
    client.query(
      `${baseCte}
       SELECT * FROM agg
       ORDER BY total_amount DESC, quantity_purchased DESC
       LIMIT $${allParams.length + 1} OFFSET $${allParams.length + 2}`,
      [...allParams, filters.limit, filters.offset]
    ),
  ]);

  const summary = summaryRes.rows[0] || {};
  return { rows: rowsRes.rows, total: Number(summary.total_products || 0), summary };
};

export const fetchPurchaseReturnsReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: prScope, values: baseVals, nextIdx } = buildScopeSql('pr', filters, 3);
  const conds = [];
  const extraVals = [];
  let idx = nextIdx;

  if (filters.supplier_id) {
    conds.push(`pr.supplier_id = $${idx++}`);
    extraVals.push(filters.supplier_id);
  }
  if (filters.status) {
    conds.push(`pr.status = $${idx++}`);
    extraVals.push(filters.status);
  } else {
    conds.push(`pr.status = 'posted'`);
  }
  if (filters.settlement_type) {
    conds.push(`pr.settlement_type = $${idx++}`);
    extraVals.push(filters.settlement_type);
  }
  if (filters.search) {
    conds.push(`(pr.return_number ILIKE $${idx} OR sup.supplier_name ILIKE $${idx} OR pi.invoice_number ILIKE $${idx})`);
    extraVals.push(`%${filters.search}%`);
    idx++;
  }

  const extraSql = conds.length ? `AND ${conds.join(' AND ')}` : '';
  const allParams = [filters.from_date, filters.to_date, ...baseVals, ...extraVals];

  const baseFrom = `
    FROM purchase_returns pr
    JOIN suppliers sup ON sup.company_id = pr.company_id AND sup.id = pr.supplier_id
    JOIN purchase_invoices pi ON pi.company_id = pr.company_id AND pi.id = pr.purchase_invoice_id
    JOIN branches b ON b.company_id = pr.company_id AND b.id = pr.branch_id
    WHERE ${prScope}
      AND ($1::DATE IS NULL OR pr.return_date >= $1::DATE)
      AND ($2::DATE IS NULL OR pr.return_date <= $2::DATE)
      ${extraSql}
  `;

  const [summaryRes, rowsRes] = await Promise.all([
    client.query(
      `
        SELECT
          COUNT(*)::INT AS total_returns,
          COALESCE(SUM(pr.subtotal), 0)::NUMERIC(18,2) AS total_subtotal,
          COALESCE(SUM(pr.tax_amount), 0)::NUMERIC(18,2) AS total_tax_amount,
          COALESCE(SUM(pr.grand_total), 0)::NUMERIC(18,2) AS total_returns_amount
        ${baseFrom}
      `,
      allParams
    ),
    client.query(
      `
        SELECT
          pr.*,
          sup.supplier_code,
          sup.supplier_name,
          pi.invoice_number,
          pi.supplier_invoice_number,
          b.branch_name,
          (SELECT COUNT(*)::INT FROM purchase_return_items pri WHERE pri.company_id = pr.company_id AND pri.purchase_return_id = pr.id) AS item_count,
          (SELECT COALESCE(SUM(pri.quantity), 0)::NUMERIC(18,3) FROM purchase_return_items pri WHERE pri.company_id = pr.company_id AND pri.purchase_return_id = pr.id) AS returned_quantity
        ${baseFrom}
        ORDER BY pr.return_date DESC, pr.id DESC
        LIMIT $${allParams.length + 1} OFFSET $${allParams.length + 2}
      `,
      [...allParams, filters.limit, filters.offset]
    ),
  ]);

  const summary = summaryRes.rows[0] || {};
  return { rows: rowsRes.rows, total: Number(summary.total_returns || 0), summary };
};
