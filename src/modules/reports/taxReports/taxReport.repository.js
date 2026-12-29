import { getDatabasePool } from '../../../database/connection.js';
import {
  FINALIZED_SALE_STATUSES,
  FINALIZED_PURCHASE_INVOICE_STATUSES,
} from '../shared/reports.types.js';
import { buildScopeSql } from '../shared/reports.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SALE_STATUS_SQL = `(${FINALIZED_SALE_STATUSES.map((s) => `'${s}'`).join(', ')})`;
const PI_STATUS_SQL = `(${FINALIZED_PURCHASE_INVOICE_STATUSES.map((s) => `'${s}'`).join(', ')})`;

export const fetchTaxSummaryReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: sScope, values: baseVals } = buildScopeSql('s', filters, 4);
  const srScope = buildScopeSql('sr', filters, 4).scopeSql;
  const piScope = buildScopeSql('pi', filters, 4).scopeSql;
  const prScope = buildScopeSql('pr', filters, 4).scopeSql;
  const params = [filters.timezone, filters.from_date, filters.to_date, ...baseVals];

  const [kpiRes, slabRes] = await Promise.all([
    client.query(
      `
        SELECT
          (SELECT COUNT(*)::INT FROM sales s
            WHERE ${sScope} AND s.status IN ${SALE_STATUS_SQL}
              AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS sales_invoice_count,
          (SELECT COALESCE(SUM(s.taxable_amount), 0)::NUMERIC(18,2) FROM sales s
            WHERE ${sScope} AND s.status IN ${SALE_STATUS_SQL}
              AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS output_taxable_amount,
          (SELECT COALESCE(SUM(s.cgst_amount), 0)::NUMERIC(18,2) FROM sales s
            WHERE ${sScope} AND s.status IN ${SALE_STATUS_SQL}
              AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS output_cgst,
          (SELECT COALESCE(SUM(s.sgst_amount), 0)::NUMERIC(18,2) FROM sales s
            WHERE ${sScope} AND s.status IN ${SALE_STATUS_SQL}
              AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS output_sgst,
          (SELECT COALESCE(SUM(s.igst_amount), 0)::NUMERIC(18,2) FROM sales s
            WHERE ${sScope} AND s.status IN ${SALE_STATUS_SQL}
              AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS output_igst,
          (SELECT COALESCE(SUM(s.cess_amount), 0)::NUMERIC(18,2) FROM sales s
            WHERE ${sScope} AND s.status IN ${SALE_STATUS_SQL}
              AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS output_cess,
          (SELECT COALESCE(SUM(sr.tax_amount), 0)::NUMERIC(18,2) FROM sales_returns sr
            WHERE ${srScope} AND sr.status = 'posted'
              AND ($2::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS sales_return_tax,
          (SELECT COUNT(*)::INT FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND ($2::DATE IS NULL OR pi.invoice_date >= $2::DATE)
              AND ($3::DATE IS NULL OR pi.invoice_date <= $3::DATE)) AS purchase_invoice_count,
          (SELECT COALESCE(SUM(pi.taxable_amount), 0)::NUMERIC(18,2) FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND ($2::DATE IS NULL OR pi.invoice_date >= $2::DATE)
              AND ($3::DATE IS NULL OR pi.invoice_date <= $3::DATE)) AS input_taxable_amount,
          (SELECT COALESCE(SUM(pi.cgst_amount), 0)::NUMERIC(18,2) FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND ($2::DATE IS NULL OR pi.invoice_date >= $2::DATE)
              AND ($3::DATE IS NULL OR pi.invoice_date <= $3::DATE)) AS input_cgst,
          (SELECT COALESCE(SUM(pi.sgst_amount), 0)::NUMERIC(18,2) FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND ($2::DATE IS NULL OR pi.invoice_date >= $2::DATE)
              AND ($3::DATE IS NULL OR pi.invoice_date <= $3::DATE)) AS input_sgst,
          (SELECT COALESCE(SUM(pi.igst_amount), 0)::NUMERIC(18,2) FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND ($2::DATE IS NULL OR pi.invoice_date >= $2::DATE)
              AND ($3::DATE IS NULL OR pi.invoice_date <= $3::DATE)) AS input_igst,
          (SELECT COALESCE(SUM(pi.cess_amount), 0)::NUMERIC(18,2) FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND ($2::DATE IS NULL OR pi.invoice_date >= $2::DATE)
              AND ($3::DATE IS NULL OR pi.invoice_date <= $3::DATE)) AS input_cess,
          (SELECT COALESCE(SUM(pr.tax_amount), 0)::NUMERIC(18,2) FROM purchase_returns pr
            WHERE ${prScope} AND pr.status = 'posted'
              AND ($2::DATE IS NULL OR pr.return_date >= $2::DATE)
              AND ($3::DATE IS NULL OR pr.return_date <= $3::DATE)) AS purchase_return_tax
      `,
      params
    ),
    client.query(
      `
        SELECT
          ROUND(si.cgst_rate + si.sgst_rate + si.igst_rate, 2)::NUMERIC(8,2) AS gst_rate,
          COUNT(*)::INT AS line_count,
          COALESCE(SUM(si.taxable_amount), 0)::NUMERIC(18,2) AS taxable_amount,
          COALESCE(SUM(si.cgst_amount), 0)::NUMERIC(18,2) AS cgst_amount,
          COALESCE(SUM(si.sgst_amount), 0)::NUMERIC(18,2) AS sgst_amount,
          COALESCE(SUM(si.igst_amount), 0)::NUMERIC(18,2) AS igst_amount,
          COALESCE(SUM(si.cgst_amount + si.sgst_amount + si.igst_amount), 0)::NUMERIC(18,2) AS total_tax
        FROM sales_items si
        JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
        WHERE ${sScope}
          AND s.status IN ${SALE_STATUS_SQL}
          AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
          AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)
        GROUP BY 1
        ORDER BY gst_rate ASC
      `,
      params
    ),
  ]);

  return {
    summary: kpiRes.rows[0] || {},
    slabs: slabRes.rows,
  };
};

export const fetchGstSalesReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: sScope, values: baseVals, nextIdx } = buildScopeSql('s', filters, 4);
  const conds = [
    sScope,
    `s.status IN ${SALE_STATUS_SQL}`,
    `($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)`,
    `($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)`,
  ];
  const extraVals = [];
  let idx = nextIdx;

  if (filters.customer_id) {
    conds.push(`s.customer_id = $${idx++}`);
    extraVals.push(filters.customer_id);
  }
  if (filters.supply_type === 'B2B') {
    conds.push(`(cu.gstin IS NOT NULL AND BTRIM(cu.gstin) <> '')`);
  } else if (filters.supply_type === 'B2C') {
    conds.push(`(cu.gstin IS NULL OR BTRIM(cu.gstin) = '')`);
  }
  if (filters.search) {
    conds.push(`(
      s.sale_number ILIKE $${idx}
      OR COALESCE(s.invoice_number, '') ILIKE $${idx}
      OR COALESCE(cu.display_name, s.customer_name_snapshot, '') ILIKE $${idx}
      OR COALESCE(cu.gstin, '') ILIKE $${idx}
    )`);
    extraVals.push(`%${filters.search}%`);
    idx++;
  }

  const allParams = [filters.timezone, filters.from_date, filters.to_date, ...baseVals, ...extraVals];
  const baseFrom = `
    FROM sales s
    JOIN branches b ON b.company_id = s.company_id AND b.id = s.branch_id
    LEFT JOIN customers cu ON cu.company_id = s.company_id AND cu.id = s.customer_id
    WHERE ${conds.join(' AND ')}
  `;

  const [summaryRes, rowsRes] = await Promise.all([
    client.query(
      `
        SELECT
          COUNT(*)::INT AS total_invoices,
          COUNT(*) FILTER (WHERE cu.gstin IS NOT NULL AND BTRIM(cu.gstin) <> '')::INT AS b2b_count,
          COUNT(*) FILTER (WHERE cu.gstin IS NULL OR BTRIM(cu.gstin) = '')::INT AS b2c_count,
          COALESCE(SUM(s.taxable_amount), 0)::NUMERIC(18,2) AS total_taxable,
          COALESCE(SUM(s.cgst_amount), 0)::NUMERIC(18,2) AS total_cgst,
          COALESCE(SUM(s.sgst_amount), 0)::NUMERIC(18,2) AS total_sgst,
          COALESCE(SUM(s.igst_amount), 0)::NUMERIC(18,2) AS total_igst,
          COALESCE(SUM(s.cess_amount), 0)::NUMERIC(18,2) AS total_cess,
          COALESCE(SUM(s.cgst_amount + s.sgst_amount + s.igst_amount + s.cess_amount), 0)::NUMERIC(18,2) AS total_tax,
          COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) AS total_invoice_value
        ${baseFrom}
      `,
      allParams
    ),
    client.query(
      `
        SELECT
          s.id,
          s.sale_number,
          s.invoice_number,
          s.sale_type,
          s.sale_date,
          s.status,
          b.branch_name,
          s.customer_id,
          COALESCE(cu.display_name, s.customer_name_snapshot, 'Walk-in Customer') AS customer_name,
          cu.gstin AS customer_gstin,
          COALESCE(cu.gst_registration_type, 'unregistered') AS gst_registration_type,
          CASE WHEN cu.gstin IS NOT NULL AND BTRIM(cu.gstin) <> '' THEN 'B2B' ELSE 'B2C' END AS supply_type,
          s.taxable_amount,
          s.cgst_amount,
          s.sgst_amount,
          s.igst_amount,
          s.cess_amount,
          (s.cgst_amount + s.sgst_amount + s.igst_amount + s.cess_amount)::NUMERIC(18,2) AS total_tax,
          s.grand_total
        ${baseFrom}
        ORDER BY s.sale_date DESC, s.id DESC
        LIMIT $${idx} OFFSET $${idx + 1}
      `,
      [...allParams, filters.limit, filters.offset]
    ),
  ]);

  const summary = summaryRes.rows[0] || {};
  return { rows: rowsRes.rows, total: Number(summary.total_invoices || 0), summary };
};

export const fetchGstPurchasesReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: piScope, values: baseVals, nextIdx } = buildScopeSql('pi', filters, 3);
  const conds = [
    piScope,
    `pi.status IN ${PI_STATUS_SQL}`,
    `($1::DATE IS NULL OR pi.invoice_date >= $1::DATE)`,
    `($2::DATE IS NULL OR pi.invoice_date <= $2::DATE)`,
  ];
  const extraVals = [];
  let idx = nextIdx;

  if (filters.supplier_id) {
    conds.push(`pi.supplier_id = $${idx++}`);
    extraVals.push(filters.supplier_id);
  }
  if (filters.supply_type === 'B2B') {
    conds.push(`(sup.gstin IS NOT NULL AND BTRIM(sup.gstin) <> '')`);
  } else if (filters.supply_type === 'B2C') {
    conds.push(`(sup.gstin IS NULL OR BTRIM(sup.gstin) = '')`);
  }
  if (filters.search) {
    conds.push(`(
      pi.invoice_number ILIKE $${idx}
      OR pi.supplier_invoice_number ILIKE $${idx}
      OR sup.supplier_name ILIKE $${idx}
      OR COALESCE(sup.gstin, '') ILIKE $${idx}
    )`);
    extraVals.push(`%${filters.search}%`);
    idx++;
  }

  const allParams = [filters.from_date, filters.to_date, ...baseVals, ...extraVals];
  const baseFrom = `
    FROM purchase_invoices pi
    JOIN branches b ON b.company_id = pi.company_id AND b.id = pi.branch_id
    JOIN suppliers sup ON sup.company_id = pi.company_id AND sup.id = pi.supplier_id
    WHERE ${conds.join(' AND ')}
  `;

  const [summaryRes, rowsRes] = await Promise.all([
    client.query(
      `
        SELECT
          COUNT(*)::INT AS total_invoices,
          COUNT(*) FILTER (WHERE sup.gstin IS NOT NULL AND BTRIM(sup.gstin) <> '')::INT AS registered_supplier_count,
          COALESCE(SUM(pi.taxable_amount), 0)::NUMERIC(18,2) AS total_taxable,
          COALESCE(SUM(pi.cgst_amount), 0)::NUMERIC(18,2) AS total_cgst,
          COALESCE(SUM(pi.sgst_amount), 0)::NUMERIC(18,2) AS total_sgst,
          COALESCE(SUM(pi.igst_amount), 0)::NUMERIC(18,2) AS total_igst,
          COALESCE(SUM(pi.cess_amount), 0)::NUMERIC(18,2) AS total_cess,
          COALESCE(SUM(pi.cgst_amount + pi.sgst_amount + pi.igst_amount + pi.cess_amount), 0)::NUMERIC(18,2) AS total_input_tax,
          COALESCE(SUM(pi.grand_total), 0)::NUMERIC(18,2) AS total_invoice_value
        ${baseFrom}
      `,
      allParams
    ),
    client.query(
      `
        SELECT
          pi.id,
          pi.invoice_number,
          pi.supplier_invoice_number,
          pi.invoice_date,
          pi.status,
          b.branch_name,
          sup.id AS supplier_id,
          sup.supplier_code,
          sup.supplier_name,
          sup.gstin AS supplier_gstin,
          sup.gst_registration_type,
          pi.taxable_amount,
          pi.cgst_amount,
          pi.sgst_amount,
          pi.igst_amount,
          pi.cess_amount,
          (pi.cgst_amount + pi.sgst_amount + pi.igst_amount + pi.cess_amount)::NUMERIC(18,2) AS total_tax,
          pi.grand_total
        ${baseFrom}
        ORDER BY pi.invoice_date DESC, pi.id DESC
        LIMIT $${idx} OFFSET $${idx + 1}
      `,
      [...allParams, filters.limit, filters.offset]
    ),
  ]);

  const summary = summaryRes.rows[0] || {};
  return { rows: rowsRes.rows, total: Number(summary.total_invoices || 0), summary };
};

export const fetchTaxCollectionReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: sScope, values: baseVals } = buildScopeSql('s', filters, 4);
  const srScope = buildScopeSql('sr', filters, 4).scopeSql;
  const params = [filters.timezone, filters.from_date, filters.to_date, ...baseVals];

  const [byRateRes, dailyRes] = await Promise.all([
    client.query(
      `
        SELECT
          ROUND(si.cgst_rate + si.sgst_rate + si.igst_rate, 2)::NUMERIC(8,2) AS tax_rate,
          ROUND(si.cgst_rate, 2)::NUMERIC(8,2) AS cgst_rate,
          ROUND(si.sgst_rate, 2)::NUMERIC(8,2) AS sgst_rate,
          ROUND(si.igst_rate, 2)::NUMERIC(8,2) AS igst_rate,
          COUNT(DISTINCT s.id)::INT AS invoice_count,
          COALESCE(SUM(si.quantity), 0)::NUMERIC(18,3) AS total_quantity,
          COALESCE(SUM(si.taxable_amount), 0)::NUMERIC(18,2) AS taxable_amount,
          COALESCE(SUM(si.cgst_amount), 0)::NUMERIC(18,2) AS cgst_amount,
          COALESCE(SUM(si.sgst_amount), 0)::NUMERIC(18,2) AS sgst_amount,
          COALESCE(SUM(si.igst_amount), 0)::NUMERIC(18,2) AS igst_amount,
          COALESCE(SUM(si.cgst_amount + si.sgst_amount + si.igst_amount), 0)::NUMERIC(18,2) AS tax_collected
        FROM sales_items si
        JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
        WHERE ${sScope}
          AND s.status IN ${SALE_STATUS_SQL}
          AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
          AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)
        GROUP BY 1, 2, 3, 4
        ORDER BY tax_rate ASC
      `,
      params
    ),
    client.query(
      `
        WITH daily_out AS (
          SELECT
            (s.sale_date AT TIME ZONE $1)::DATE AS report_date,
            COALESCE(SUM(s.taxable_amount), 0)::NUMERIC(18,2) AS taxable_sales,
            COALESCE(SUM(s.cgst_amount), 0)::NUMERIC(18,2) AS cgst_collected,
            COALESCE(SUM(s.sgst_amount), 0)::NUMERIC(18,2) AS sgst_collected,
            COALESCE(SUM(s.igst_amount), 0)::NUMERIC(18,2) AS igst_collected,
            COALESCE(SUM(s.cess_amount), 0)::NUMERIC(18,2) AS cess_collected,
            COALESCE(SUM(s.cgst_amount + s.sgst_amount + s.igst_amount + s.cess_amount), 0)::NUMERIC(18,2) AS gross_tax_collected
          FROM sales s
          WHERE ${sScope}
            AND s.status IN ${SALE_STATUS_SQL}
            AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
            AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)
          GROUP BY 1
        ),
        daily_ret AS (
          SELECT
            (sr.return_date AT TIME ZONE $1)::DATE AS report_date,
            COALESCE(SUM(sr.tax_amount), 0)::NUMERIC(18,2) AS tax_reversed
          FROM sales_returns sr
          WHERE ${srScope}
            AND sr.status = 'posted'
            AND ($2::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE >= $2::DATE)
            AND ($3::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE <= $3::DATE)
          GROUP BY 1
        )
        SELECT
          o.report_date,
          o.taxable_sales,
          o.cgst_collected,
          o.sgst_collected,
          o.igst_collected,
          o.cess_collected,
          o.gross_tax_collected,
          COALESCE(r.tax_reversed, 0)::NUMERIC(18,2) AS tax_reversed,
          (o.gross_tax_collected - COALESCE(r.tax_reversed, 0))::NUMERIC(18,2) AS net_tax_collected
        FROM daily_out o
        LEFT JOIN daily_ret r ON r.report_date = o.report_date
        ORDER BY o.report_date DESC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}
      `,
      [...params, filters.limit, filters.offset]
    ),
  ]);

  return {
    byRate: byRateRes.rows,
    dailyRows: dailyRes.rows,
  };
};
