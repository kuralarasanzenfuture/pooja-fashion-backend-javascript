import { getDatabasePool } from '../../../database/connection.js';
import {
  FINALIZED_SALE_STATUSES,
  FINALIZED_PURCHASE_INVOICE_STATUSES,
} from '../shared/analysis.types.js';
import { buildScopeSql } from '../shared/analysis.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const SALE_STATUS_SQL = `(${FINALIZED_SALE_STATUSES.map((s) => `'${s}'`).join(', ')})`;
const PI_STATUS_SQL = `(${FINALIZED_PURCHASE_INVOICE_STATUSES.map((s) => `'${s}'`).join(', ')})`;

export const fetchProfitKpiComparison = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: sScope, values: baseVals } = buildScopeSql('s', filters, 6);
  const srScope = buildScopeSql('sr', filters, 6).scopeSql;
  const piScope = buildScopeSql('pi', filters, 6).scopeSql;
  const params = [
    filters.timezone,
    filters.from_date,
    filters.to_date,
    filters.prev_from_date,
    filters.prev_to_date,
    ...baseVals,
  ];

  const [salesRes, cogsRes, retCostRes, costRes] = await Promise.all([
    client.query(
      `
        SELECT
          COALESCE(SUM(s.grand_total) FILTER (WHERE (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE), 0)::NUMERIC(18,2) AS curr_gross_sales_incl_tax,
          COALESCE(SUM(s.item_discount_amount + s.bill_discount_amount) FILTER (WHERE (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE), 0)::NUMERIC(18,2) AS curr_discounts,
          COALESCE(SUM(s.taxable_amount) FILTER (WHERE (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE), 0)::NUMERIC(18,2) AS curr_sales_taxable,
          COALESCE(SUM(s.taxable_amount) FILTER (WHERE (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $4::DATE AND $5::DATE), 0)::NUMERIC(18,2) AS prev_sales_taxable,
          (SELECT COALESCE(SUM(sr.taxable_amount), 0)::NUMERIC(18,2)
            FROM (
              SELECT sr.return_date, SUM(sri.taxable_amount) AS taxable_amount
              FROM sales_returns sr
              JOIN sales_return_items sri ON sri.company_id = sr.company_id AND sri.sales_return_id = sr.id
              WHERE ${srScope} AND sr.status = 'posted'
              GROUP BY sr.id, sr.return_date
            ) sr
            WHERE (sr.return_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE) AS curr_returns_taxable,
          (SELECT COALESCE(SUM(sr.taxable_amount), 0)::NUMERIC(18,2)
            FROM (
              SELECT sr.return_date, SUM(sri.taxable_amount) AS taxable_amount
              FROM sales_returns sr
              JOIN sales_return_items sri ON sri.company_id = sr.company_id AND sri.sales_return_id = sr.id
              WHERE ${srScope} AND sr.status = 'posted'
              GROUP BY sr.id, sr.return_date
            ) sr
            WHERE (sr.return_date AT TIME ZONE $1)::DATE BETWEEN $4::DATE AND $5::DATE) AS prev_returns_taxable
        FROM sales s
        WHERE ${sScope}
          AND s.status IN ${SALE_STATUS_SQL}
          AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $4::DATE AND $3::DATE
      `,
      params
    ),
    client.query(
      `
        SELECT
          COALESCE(SUM(si.quantity * si.unit_cost) FILTER (WHERE (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE), 0)::NUMERIC(18,2) AS curr_gross_cogs,
          COALESCE(SUM(si.quantity * si.unit_cost) FILTER (WHERE (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $4::DATE AND $5::DATE), 0)::NUMERIC(18,2) AS prev_gross_cogs
        FROM sales_items si
        JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
        WHERE ${sScope}
          AND s.status IN ${SALE_STATUS_SQL}
          AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $4::DATE AND $3::DATE
      `,
      params
    ),
    client.query(
      `
        SELECT
          COALESCE(SUM(sri.return_quantity * si.unit_cost) FILTER (WHERE (sr.return_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE), 0)::NUMERIC(18,2) AS curr_returned_cogs,
          COALESCE(SUM(sri.return_quantity * si.unit_cost) FILTER (WHERE (sr.return_date AT TIME ZONE $1)::DATE BETWEEN $4::DATE AND $5::DATE), 0)::NUMERIC(18,2) AS prev_returned_cogs
        FROM sales_return_items sri
        JOIN sales_returns sr ON sr.company_id = sri.company_id AND sr.id = sri.sales_return_id
        JOIN sales_items si ON si.company_id = sri.company_id AND si.id = sri.original_sale_item_id
        WHERE ${srScope}
          AND sr.status = 'posted'
          AND (sr.return_date AT TIME ZONE $1)::DATE BETWEEN $4::DATE AND $3::DATE
      `,
      params
    ),
    client.query(
      `
        SELECT
          COALESCE(SUM(pi.freight_amount + pi.other_charges) FILTER (WHERE pi.invoice_date BETWEEN $2::DATE AND $3::DATE), 0)::NUMERIC(18,2) AS curr_direct_charges,
          COALESCE(SUM(pi.freight_amount + pi.other_charges) FILTER (WHERE pi.invoice_date BETWEEN $4::DATE AND $5::DATE), 0)::NUMERIC(18,2) AS prev_direct_charges,
          COALESCE(SUM(pi.taxable_amount) FILTER (WHERE pi.invoice_date BETWEEN $2::DATE AND $3::DATE), 0)::NUMERIC(18,2) AS curr_purchases_taxable,
          0 * LENGTH($1) AS tz_guard
        FROM purchase_invoices pi
        WHERE ${piScope}
          AND pi.status IN ${PI_STATUS_SQL}
          AND pi.invoice_date BETWEEN $4::DATE AND $3::DATE
      `,
      params
    ),
  ]);

  return {
    ...(salesRes.rows[0] || {}),
    ...(cogsRes.rows[0] || {}),
    ...(retCostRes.rows[0] || {}),
    ...(costRes.rows[0] || {}),
  };
};

export const fetchProfitTrends = async (filters = {}, db = null) => {
  const client = db || getPool();
  const truncUnit = filters.granularity === 'day' ? 'day' : 'month';
  const { scopeSql: sScope, values: baseVals } = buildScopeSql('s', filters, 5);
  const srScope = buildScopeSql('sr', filters, 5).scopeSql;
  const params = [filters.timezone, filters.from_date, filters.to_date, truncUnit, ...baseVals];

  const res = await client.query(
    `
      WITH item_p AS (
        SELECT
          DATE_TRUNC($4, (s.sale_date AT TIME ZONE $1))::DATE AS period_start,
          COUNT(DISTINCT s.id)::INT AS invoice_count,
          COALESCE(SUM(si.taxable_amount), 0)::NUMERIC(18,2) AS sales_taxable,
          COALESCE(SUM(si.discount_amount), 0)::NUMERIC(18,2) AS discount_amount,
          COALESCE(SUM(si.quantity * si.unit_cost), 0)::NUMERIC(18,2) AS gross_cogs
        FROM sales_items si
        JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
        WHERE ${sScope}
          AND s.status IN ${SALE_STATUS_SQL}
          AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
        GROUP BY 1
      ),
      ret_p AS (
        SELECT
          DATE_TRUNC($4, (sr.return_date AT TIME ZONE $1))::DATE AS period_start,
          COALESCE(SUM(sri.taxable_amount), 0)::NUMERIC(18,2) AS returns_taxable,
          COALESCE(SUM(sri.return_quantity * si.unit_cost), 0)::NUMERIC(18,2) AS returned_cogs
        FROM sales_return_items sri
        JOIN sales_returns sr ON sr.company_id = sri.company_id AND sr.id = sri.sales_return_id
        JOIN sales_items si ON si.company_id = sri.company_id AND si.id = sri.original_sale_item_id
        WHERE ${srScope}
          AND sr.status = 'posted'
          AND (sr.return_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
        GROUP BY 1
      )
      SELECT
        ip.period_start,
        ip.invoice_count,
        ip.discount_amount,
        (ip.sales_taxable - COALESCE(rp.returns_taxable, 0))::NUMERIC(18,2) AS net_revenue,
        GREATEST(0, ip.gross_cogs - COALESCE(rp.returned_cogs, 0))::NUMERIC(18,2) AS net_cogs,
        ((ip.sales_taxable - COALESCE(rp.returns_taxable, 0)) - GREATEST(0, ip.gross_cogs - COALESCE(rp.returned_cogs, 0)))::NUMERIC(18,2) AS gross_profit
      FROM item_p ip
      LEFT JOIN ret_p rp ON rp.period_start = ip.period_start
      ORDER BY ip.period_start ASC
    `,
    params
  );

  return res.rows;
};

export const fetchProfitByDimensions = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: sScope, values: baseVals, nextIdx } = buildScopeSql('s', filters, 4);
  const baseParams = [filters.timezone, filters.from_date, filters.to_date, ...baseVals];

  const prodConds = [];
  const prodExtraVals = [];
  let idx = nextIdx;
  if (filters.category_id) {
    prodConds.push(`p.category_id = $${idx++}`);
    prodExtraVals.push(filters.category_id);
  }
  if (filters.brand_id) {
    prodConds.push(`p.brand_id = $${idx++}`);
    prodExtraVals.push(filters.brand_id);
  }
  if (filters.search) {
    prodConds.push(`(p.product_name ILIKE $${idx} OR p.product_code ILIKE $${idx})`);
    prodExtraVals.push(`%${filters.search}%`);
    idx++;
  }
  const prodExtraSql = prodConds.length ? `AND ${prodConds.join(' AND ')}` : '';
  const prodParams = [...baseParams, ...prodExtraVals, filters.limit];

  const baseWhere = `
    WHERE ${sScope}
      AND s.status IN ${SALE_STATUS_SQL}
      AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
  `;

  const [catRes, brandRes, branchRes, topProdRes, lowMarginRes] = await Promise.all([
    client.query(
      `
        SELECT
          c.id AS category_id,
          c.category_code,
          c.category_name,
          COALESCE(SUM(si.quantity), 0)::NUMERIC(18,3) AS units_sold,
          COALESCE(SUM(si.discount_amount), 0)::NUMERIC(18,2) AS discount_amount,
          COALESCE(SUM(si.taxable_amount), 0)::NUMERIC(18,2) AS net_revenue,
          COALESCE(SUM(si.quantity * si.unit_cost), 0)::NUMERIC(18,2) AS cogs_amount,
          (COALESCE(SUM(si.taxable_amount), 0) - COALESCE(SUM(si.quantity * si.unit_cost), 0))::NUMERIC(18,2) AS gross_profit
        FROM sales_items si
        JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
        JOIN products p ON p.company_id = si.company_id AND p.id = si.product_id
        JOIN categories c ON c.company_id = p.company_id AND c.id = p.category_id
        ${baseWhere}
        GROUP BY c.id, c.category_code, c.category_name
        ORDER BY gross_profit DESC
      `,
      baseParams
    ),
    client.query(
      `
        SELECT
          br.id AS brand_id,
          COALESCE(br.brand_code, 'UNBRANDED') AS brand_code,
          COALESCE(br.brand_name, 'Unbranded') AS brand_name,
          COALESCE(SUM(si.quantity), 0)::NUMERIC(18,3) AS units_sold,
          COALESCE(SUM(si.discount_amount), 0)::NUMERIC(18,2) AS discount_amount,
          COALESCE(SUM(si.taxable_amount), 0)::NUMERIC(18,2) AS net_revenue,
          COALESCE(SUM(si.quantity * si.unit_cost), 0)::NUMERIC(18,2) AS cogs_amount,
          (COALESCE(SUM(si.taxable_amount), 0) - COALESCE(SUM(si.quantity * si.unit_cost), 0))::NUMERIC(18,2) AS gross_profit
        FROM sales_items si
        JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
        JOIN products p ON p.company_id = si.company_id AND p.id = si.product_id
        LEFT JOIN brands br ON br.company_id = p.company_id AND br.id = p.brand_id
        ${baseWhere}
        GROUP BY br.id, br.brand_code, br.brand_name
        ORDER BY gross_profit DESC
      `,
      baseParams
    ),
    client.query(
      `
        SELECT
          b.id AS branch_id,
          b.branch_code,
          b.branch_name,
          COUNT(DISTINCT s.id)::INT AS invoice_count,
          COALESCE(SUM(si.taxable_amount), 0)::NUMERIC(18,2) AS net_revenue,
          COALESCE(SUM(si.quantity * si.unit_cost), 0)::NUMERIC(18,2) AS cogs_amount,
          (COALESCE(SUM(si.taxable_amount), 0) - COALESCE(SUM(si.quantity * si.unit_cost), 0))::NUMERIC(18,2) AS gross_profit
        FROM sales_items si
        JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
        JOIN branches b ON b.company_id = s.company_id AND b.id = s.branch_id
        ${baseWhere}
        GROUP BY b.id, b.branch_code, b.branch_name
        ORDER BY gross_profit DESC
      `,
      baseParams
    ),
    client.query(
      `
        SELECT
          p.id AS product_id,
          p.product_code,
          p.product_name,
          c.category_name,
          br.brand_name,
          COALESCE(SUM(si.quantity), 0)::NUMERIC(18,3) AS units_sold,
          COALESCE(SUM(si.discount_amount), 0)::NUMERIC(18,2) AS discount_amount,
          COALESCE(SUM(si.taxable_amount), 0)::NUMERIC(18,2) AS net_revenue,
          COALESCE(SUM(si.quantity * si.unit_cost), 0)::NUMERIC(18,2) AS cogs_amount,
          (COALESCE(SUM(si.taxable_amount), 0) - COALESCE(SUM(si.quantity * si.unit_cost), 0))::NUMERIC(18,2) AS gross_profit
        FROM sales_items si
        JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
        JOIN products p ON p.company_id = si.company_id AND p.id = si.product_id
        LEFT JOIN categories c ON c.company_id = p.company_id AND c.id = p.category_id
        LEFT JOIN brands br ON br.company_id = p.company_id AND br.id = p.brand_id
        ${baseWhere}
          ${prodExtraSql}
        GROUP BY p.id, p.product_code, p.product_name, c.category_name, br.brand_name
        ORDER BY gross_profit DESC
        LIMIT $${idx}
      `,
      prodParams
    ),
    client.query(
      `
        SELECT
          p.id AS product_id,
          p.product_code,
          p.product_name,
          c.category_name,
          COALESCE(SUM(si.quantity), 0)::NUMERIC(18,3) AS units_sold,
          COALESCE(SUM(si.discount_amount), 0)::NUMERIC(18,2) AS discount_amount,
          COALESCE(SUM(si.taxable_amount), 0)::NUMERIC(18,2) AS net_revenue,
          COALESCE(SUM(si.quantity * si.unit_cost), 0)::NUMERIC(18,2) AS cogs_amount,
          (COALESCE(SUM(si.taxable_amount), 0) - COALESCE(SUM(si.quantity * si.unit_cost), 0))::NUMERIC(18,2) AS gross_profit,
          CASE WHEN COALESCE(SUM(si.taxable_amount), 0) > 0
            THEN ROUND(((COALESCE(SUM(si.taxable_amount), 0) - COALESCE(SUM(si.quantity * si.unit_cost), 0)) * 100.0 / SUM(si.taxable_amount)), 2)
            ELSE 0
          END AS margin_pct
        FROM sales_items si
        JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
        JOIN products p ON p.company_id = si.company_id AND p.id = si.product_id
        LEFT JOIN categories c ON c.company_id = p.company_id AND c.id = p.category_id
        ${baseWhere}
          ${prodExtraSql}
        GROUP BY p.id, p.product_code, p.product_name, c.category_name
        HAVING COALESCE(SUM(si.taxable_amount), 0) > 0
        ORDER BY margin_pct ASC, gross_profit ASC
        LIMIT $${idx}
      `,
      prodParams
    ),
  ]);

  return {
    categories: catRes.rows,
    brands: brandRes.rows,
    branches: branchRes.rows,
    topProducts: topProdRes.rows,
    lowestMarginProducts: lowMarginRes.rows,
  };
};
