import { getDatabasePool } from '../../../database/connection.js';
import { FINALIZED_SALE_STATUSES } from '../shared/analysis.types.js';
import { buildScopeSql } from '../shared/analysis.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const FINALIZED_SQL = `(${FINALIZED_SALE_STATUSES.map((s) => `'${s}'`).join(', ')})`;

const buildProductFilters = (filters, idxStart, extraVals) => {
  const conds = [];
  let idx = idxStart;
  if (filters.category_id) {
    conds.push(`p.category_id = $${idx++}`);
    extraVals.push(filters.category_id);
  }
  if (filters.brand_id) {
    conds.push(`p.brand_id = $${idx++}`);
    extraVals.push(filters.brand_id);
  }
  if (filters.color_id) {
    conds.push(`pv.color_id = $${idx++}`);
    extraVals.push(filters.color_id);
  }
  if (filters.material_id) {
    conds.push(`pv.material_id = $${idx++}`);
    extraVals.push(filters.material_id);
  }
  if (filters.search) {
    conds.push(`(p.product_name ILIKE $${idx} OR p.product_code ILIKE $${idx})`);
    extraVals.push(`%${filters.search}%`);
    idx++;
  }
  return {
    extraSql: conds.length ? `AND ${conds.join(' AND ')}` : '',
    nextIdx: idx,
  };
};

export const fetchProductCatalogKpis = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: sScope, values: baseVals } = buildScopeSql('s', filters, 4);
  const srScope = buildScopeSql('sr', filters, 4).scopeSql;
  const prodCompanyCond = filters.company_id !== null && filters.company_id !== undefined
    ? `WHERE company_id = $1`
    : '';
  const params = [filters.timezone, filters.from_date, filters.to_date, ...baseVals];

  const [catalogRes, perfRes] = await Promise.all([
    client.query(
      `
        SELECT
          (SELECT COUNT(*)::INT FROM products ${prodCompanyCond} ${prodCompanyCond ? 'AND' : 'WHERE'} is_active = TRUE) AS active_products,
          (SELECT COUNT(*)::INT FROM product_variants ${prodCompanyCond} ${prodCompanyCond ? 'AND' : 'WHERE'} is_active = TRUE) AS active_variants,
          (SELECT COUNT(*)::INT FROM product_variant_items ${prodCompanyCond} ${prodCompanyCond ? 'AND' : 'WHERE'} is_active = TRUE) AS active_skus
      `,
      filters.company_id !== null && filters.company_id !== undefined ? [filters.company_id] : []
    ),
    client.query(
      `
        SELECT
          COUNT(DISTINCT si.product_id)::INT AS products_sold_count,
          COALESCE(SUM(si.quantity), 0)::NUMERIC(18,3) AS units_sold,
          COALESCE(SUM(si.gross_amount), 0)::NUMERIC(18,2) AS gross_amount,
          COALESCE(SUM(si.discount_amount), 0)::NUMERIC(18,2) AS discount_amount,
          COALESCE(SUM(si.taxable_amount), 0)::NUMERIC(18,2) AS net_sales_revenue,
          COALESCE(SUM(si.line_total), 0)::NUMERIC(18,2) AS total_sales_incl_tax,
          COALESCE(SUM(si.quantity * si.unit_cost), 0)::NUMERIC(18,2) AS cogs_amount,
          (SELECT COALESCE(SUM(sri.return_quantity), 0)::NUMERIC(18,3)
            FROM sales_return_items sri
            JOIN sales_returns sr ON sr.company_id = sri.company_id AND sr.id = sri.sales_return_id
            WHERE ${srScope} AND sr.status = 'posted'
              AND (sr.return_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE) AS returned_units,
          (SELECT COALESCE(SUM(sri.line_total), 0)::NUMERIC(18,2)
            FROM sales_return_items sri
            JOIN sales_returns sr ON sr.company_id = sri.company_id AND sr.id = sri.sales_return_id
            WHERE ${srScope} AND sr.status = 'posted'
              AND (sr.return_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE) AS returned_amount
        FROM sales_items si
        JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
        WHERE ${sScope}
          AND s.status IN ${FINALIZED_SQL}
          AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
      `,
      params
    ),
  ]);

  return {
    catalog: catalogRes.rows[0] || {},
    performance: perfRes.rows[0] || {},
  };
};

export const fetchProductAbcClassification = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: sScope, values: baseVals, nextIdx } = buildScopeSql('s', filters, 4);
  const srScope = buildScopeSql('sr', filters, 4).scopeSql;
  const extraVals = [];
  const { extraSql, nextIdx: afterFilterIdx } = buildProductFilters(filters, nextIdx, extraVals);
  let idx = afterFilterIdx;

  let abcWhere = '';
  if (filters.abc_class && filters.abc_class !== 'all') {
    abcWhere = `WHERE abc_class = $${idx++}`;
    extraVals.push(filters.abc_class);
  }

  const allParams = [filters.timezone, filters.from_date, filters.to_date, ...baseVals, ...extraVals];

  const baseCte = `
    WITH ret_agg AS (
      SELECT
        sri.product_id,
        COALESCE(SUM(sri.return_quantity), 0)::NUMERIC(18,3) AS returned_qty,
        COALESCE(SUM(sri.line_total), 0)::NUMERIC(18,2) AS returned_amount
      FROM sales_return_items sri
      JOIN sales_returns sr ON sr.company_id = sri.company_id AND sr.id = sri.sales_return_id
      WHERE ${srScope}
        AND sr.status = 'posted'
        AND (sr.return_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
      GROUP BY sri.product_id
    ),
    prod_agg AS (
      SELECT
        p.id AS product_id,
        p.product_code,
        p.product_name,
        c.category_name,
        br.brand_name,
        COUNT(DISTINCT s.id)::INT AS invoice_count,
        COALESCE(SUM(si.quantity), 0)::NUMERIC(18,3) AS units_sold,
        COALESCE(MAX(ra.returned_qty), 0)::NUMERIC(18,3) AS returned_qty,
        COALESCE(SUM(si.gross_amount), 0)::NUMERIC(18,2) AS gross_amount,
        COALESCE(SUM(si.discount_amount), 0)::NUMERIC(18,2) AS discount_amount,
        COALESCE(SUM(si.taxable_amount), 0)::NUMERIC(18,2) AS taxable_revenue,
        COALESCE(SUM(si.line_total), 0)::NUMERIC(18,2) AS sales_incl_tax,
        COALESCE(MAX(ra.returned_amount), 0)::NUMERIC(18,2) AS returned_amount,
        (COALESCE(SUM(si.line_total), 0) - COALESCE(MAX(ra.returned_amount), 0))::NUMERIC(18,2) AS net_revenue,
        COALESCE(SUM(si.quantity * si.unit_cost), 0)::NUMERIC(18,2) AS cogs_amount,
        (COALESCE(SUM(si.taxable_amount), 0) - COALESCE(SUM(si.quantity * si.unit_cost), 0))::NUMERIC(18,2) AS gross_profit
      FROM sales_items si
      JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
      JOIN products p ON p.company_id = si.company_id AND p.id = si.product_id
      JOIN product_variants pv ON pv.company_id = si.company_id AND pv.id = si.variant_id
      LEFT JOIN categories c ON c.company_id = p.company_id AND c.id = p.category_id
      LEFT JOIN brands br ON br.company_id = p.company_id AND br.id = p.brand_id
      LEFT JOIN ret_agg ra ON ra.product_id = p.id
      WHERE ${sScope}
        AND s.status IN ${FINALIZED_SQL}
        AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
        ${extraSql}
      GROUP BY p.id, p.product_code, p.product_name, c.category_name, br.brand_name
    ),
    ranked AS (
      SELECT
        *,
        COALESCE(SUM(GREATEST(net_revenue, 0)) OVER (), 0)::NUMERIC(18,2) AS total_positive_revenue,
        COALESCE(SUM(GREATEST(net_revenue, 0)) OVER (ORDER BY net_revenue DESC, product_id ASC), 0)::NUMERIC(18,2) AS cumulative_revenue
      FROM prod_agg
    ),
    classified AS (
      SELECT
        *,
        CASE
          WHEN net_revenue <= 0 OR total_positive_revenue <= 0 THEN 'C'
          WHEN (cumulative_revenue * 100.0 / total_positive_revenue) <= 80 THEN 'A'
          WHEN (cumulative_revenue * 100.0 / total_positive_revenue) <= 95 THEN 'B'
          ELSE 'C'
        END AS abc_class
      FROM ranked
    )
  `;

  const [tierSummaryRes, rowsRes] = await Promise.all([
    client.query(
      `
        ${baseCte}
        SELECT
          abc_class,
          COUNT(*)::INT AS product_count,
          COALESCE(SUM(net_revenue), 0)::NUMERIC(18,2) AS net_revenue,
          COALESCE(SUM(gross_profit), 0)::NUMERIC(18,2) AS gross_profit,
          COALESCE(SUM(units_sold), 0)::NUMERIC(18,3) AS units_sold
        FROM classified
        GROUP BY abc_class
        ORDER BY abc_class ASC
      `,
      allParams.slice(0, abcWhere ? allParams.length - 1 : allParams.length)
    ),
    client.query(
      `
        ${baseCte}
        SELECT * FROM classified
        ${abcWhere}
        ORDER BY net_revenue DESC, product_id ASC
        LIMIT $${idx} OFFSET $${idx + 1}
      `,
      [...allParams, filters.limit, filters.offset]
    ),
  ]);

  return { tiers: tierSummaryRes.rows, rows: rowsRes.rows };
};

export const fetchProductAttributeBreakdown = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: sScope, values: baseVals } = buildScopeSql('s', filters, 4);
  const params = [filters.timezone, filters.from_date, filters.to_date, ...baseVals];

  const baseWhere = `
    WHERE ${sScope}
      AND s.status IN ${FINALIZED_SQL}
      AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
  `;

  const [catRes, brandRes, colorRes, materialRes] = await Promise.all([
    client.query(
      `
        SELECT
          c.id AS id,
          c.category_code AS code,
          c.category_name AS name,
          COUNT(DISTINCT si.product_id)::INT AS product_count,
          COALESCE(SUM(si.quantity), 0)::NUMERIC(18,3) AS units_sold,
          COALESCE(SUM(si.line_total), 0)::NUMERIC(18,2) AS total_sales,
          (COALESCE(SUM(si.taxable_amount), 0) - COALESCE(SUM(si.quantity * si.unit_cost), 0))::NUMERIC(18,2) AS gross_profit
        FROM sales_items si
        JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
        JOIN products p ON p.company_id = si.company_id AND p.id = si.product_id
        JOIN categories c ON c.company_id = p.company_id AND c.id = p.category_id
        ${baseWhere}
        GROUP BY c.id, c.category_code, c.category_name
        ORDER BY total_sales DESC
      `,
      params
    ),
    client.query(
      `
        SELECT
          br.id AS id,
          COALESCE(br.brand_code, 'UNBRANDED') AS code,
          COALESCE(br.brand_name, 'Unbranded') AS name,
          COUNT(DISTINCT si.product_id)::INT AS product_count,
          COALESCE(SUM(si.quantity), 0)::NUMERIC(18,3) AS units_sold,
          COALESCE(SUM(si.line_total), 0)::NUMERIC(18,2) AS total_sales,
          (COALESCE(SUM(si.taxable_amount), 0) - COALESCE(SUM(si.quantity * si.unit_cost), 0))::NUMERIC(18,2) AS gross_profit
        FROM sales_items si
        JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
        JOIN products p ON p.company_id = si.company_id AND p.id = si.product_id
        LEFT JOIN brands br ON br.company_id = p.company_id AND br.id = p.brand_id
        ${baseWhere}
        GROUP BY br.id, br.brand_code, br.brand_name
        ORDER BY total_sales DESC
      `,
      params
    ),
    client.query(
      `
        SELECT
          col.id AS color_id,
          COALESCE(col.color_code, 'UNSPECIFIED') AS color_code,
          COALESCE(col.color_name, 'Unspecified') AS color_name,
          col.hex_code,
          COALESCE(SUM(si.quantity), 0)::NUMERIC(18,3) AS units_sold,
          COALESCE(SUM(si.line_total), 0)::NUMERIC(18,2) AS total_sales
        FROM sales_items si
        JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
        JOIN product_variants pv ON pv.company_id = si.company_id AND pv.id = si.variant_id
        LEFT JOIN colors col ON col.company_id = pv.company_id AND col.id = pv.color_id
        ${baseWhere}
        GROUP BY col.id, col.color_code, col.color_name, col.hex_code
        ORDER BY total_sales DESC
        LIMIT 25
      `,
      params
    ),
    client.query(
      `
        SELECT
          mat.id AS material_id,
          COALESCE(mat.material_code, 'UNSPECIFIED') AS material_code,
          COALESCE(mat.material_name, 'Unspecified') AS material_name,
          COALESCE(SUM(si.quantity), 0)::NUMERIC(18,3) AS units_sold,
          COALESCE(SUM(si.line_total), 0)::NUMERIC(18,2) AS total_sales
        FROM sales_items si
        JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
        JOIN product_variants pv ON pv.company_id = si.company_id AND pv.id = si.variant_id
        LEFT JOIN materials mat ON mat.company_id = pv.company_id AND mat.id = pv.material_id
        ${baseWhere}
        GROUP BY mat.id, mat.material_code, mat.material_name
        ORDER BY total_sales DESC
        LIMIT 25
      `,
      params
    ),
  ]);

  return {
    categories: catRes.rows,
    brands: brandRes.rows,
    colors: colorRes.rows,
    materials: materialRes.rows,
  };
};

export const fetchProductReturnsAndDiscountImpact = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: sScope, values: baseVals } = buildScopeSql('s', filters, 4);
  const srScope = buildScopeSql('sr', filters, 4).scopeSql;
  const params = [filters.timezone, filters.from_date, filters.to_date, ...baseVals];

  const [reasonRes, hotspotRes, discountTierRes] = await Promise.all([
    client.query(
      `
        SELECT
          sr.return_reason,
          sri.stock_disposition,
          COUNT(*)::INT AS item_count,
          COALESCE(SUM(sri.return_quantity), 0)::NUMERIC(18,3) AS returned_qty,
          COALESCE(SUM(sri.line_total), 0)::NUMERIC(18,2) AS returned_amount
        FROM sales_return_items sri
        JOIN sales_returns sr ON sr.company_id = sri.company_id AND sr.id = sri.sales_return_id
        WHERE ${srScope}
          AND sr.status = 'posted'
          AND (sr.return_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
        GROUP BY sr.return_reason, sri.stock_disposition
        ORDER BY returned_amount DESC
      `,
      params
    ),
    client.query(
      `
        WITH sold AS (
          SELECT
            si.product_id,
            COALESCE(SUM(si.quantity), 0)::NUMERIC(18,3) AS units_sold,
            COALESCE(SUM(si.line_total), 0)::NUMERIC(18,2) AS gross_sales
          FROM sales_items si
          JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
          WHERE ${sScope} AND s.status IN ${FINALIZED_SQL}
            AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
          GROUP BY si.product_id
        ),
        ret AS (
          SELECT
            sri.product_id,
            COALESCE(SUM(sri.return_quantity), 0)::NUMERIC(18,3) AS returned_qty,
            COALESCE(SUM(sri.line_total), 0)::NUMERIC(18,2) AS returned_amount
          FROM sales_return_items sri
          JOIN sales_returns sr ON sr.company_id = sri.company_id AND sr.id = sri.sales_return_id
          WHERE ${srScope} AND sr.status = 'posted'
            AND (sr.return_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
          GROUP BY sri.product_id
        )
        SELECT
          p.id AS product_id,
          p.product_code,
          p.product_name,
          COALESCE(so.units_sold, 0)::NUMERIC(18,3) AS units_sold,
          ret.returned_qty,
          ret.returned_amount,
          CASE WHEN COALESCE(so.units_sold, 0) > 0
            THEN ROUND((ret.returned_qty * 100.0 / so.units_sold), 2)::NUMERIC(8,2)
            ELSE 100::NUMERIC(8,2)
          END AS return_rate_pct
        FROM ret
        JOIN products p ON p.id = ret.product_id
        LEFT JOIN sold so ON so.product_id = ret.product_id
        ORDER BY ret.returned_amount DESC, return_rate_pct DESC
        LIMIT 15
      `,
      params
    ),
    client.query(
      `
        WITH tiered AS (
          SELECT
            CASE
              WHEN COALESCE(si.discount_amount, 0) <= 0 THEN 'NO_DISCOUNT'
              WHEN si.gross_amount > 0 AND (si.discount_amount * 100.0 / si.gross_amount) <= 10 THEN 'UP_TO_10_PCT'
              WHEN si.gross_amount > 0 AND (si.discount_amount * 100.0 / si.gross_amount) <= 25 THEN '11_TO_25_PCT'
              ELSE 'ABOVE_25_PCT'
            END AS discount_tier,
            si.quantity,
            si.gross_amount,
            si.discount_amount,
            si.taxable_amount,
            si.unit_cost
          FROM sales_items si
          JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
          WHERE ${sScope} AND s.status IN ${FINALIZED_SQL}
            AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
        )
        SELECT
          discount_tier,
          COUNT(*)::INT AS line_count,
          COALESCE(SUM(quantity), 0)::NUMERIC(18,3) AS units_sold,
          COALESCE(SUM(gross_amount), 0)::NUMERIC(18,2) AS gross_amount,
          COALESCE(SUM(discount_amount), 0)::NUMERIC(18,2) AS discount_amount,
          COALESCE(SUM(taxable_amount), 0)::NUMERIC(18,2) AS net_revenue,
          (COALESCE(SUM(taxable_amount), 0) - COALESCE(SUM(quantity * unit_cost), 0))::NUMERIC(18,2) AS gross_profit
        FROM tiered
        GROUP BY discount_tier
        ORDER BY net_revenue DESC
      `,
      params
    ),
  ]);

  return {
    reasons: reasonRes.rows,
    hotspots: hotspotRes.rows,
    discount_tiers: discountTierRes.rows,
  };
};
