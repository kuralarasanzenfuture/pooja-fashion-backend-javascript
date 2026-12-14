import { getDatabasePool } from '../../database/connection.js';
import { DEFAULT_DASHBOARD_TIMEZONE } from './dashboard.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const FINALIZED_SQL_LIST = `('posted', 'partially_returned', 'returned')`;

const buildScopeFilter = (alias, filters = {}, startIdx = 1) => {
  const conditions = [];
  const values = [];
  let idx = startIdx;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`${alias}.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.branch_id !== undefined && filters.branch_id !== null) {
    conditions.push(`${alias}.branch_id = $${idx++}`);
    values.push(filters.branch_id);
  }

  return {
    scopeSql: conditions.length ? conditions.join(' AND ') : '1=1',
    values,
    nextIdx: idx,
  };
};

export const fetchSalesSummaryRow = async (filters = {}, db = null) => {
  const client = db || getPool();
  const tz = filters.timezone || DEFAULT_DASHBOARD_TIMEZONE;
  const asOfDate = filters.as_of_date || null;
  const fromDate = filters.from_date || null;
  const toDate = filters.to_date || null;

  const { scopeSql, values, nextIdx } = buildScopeFilter('s', filters, 4);

  const res = await client.query(
    `
      WITH ref AS (
        SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d
      )
      SELECT
        COALESCE(SUM(s.grand_total) FILTER (WHERE (s.sale_date AT TIME ZONE $2)::DATE = ref.d), 0)::NUMERIC(18,2) AS today_sales,
        COALESCE(SUM(s.grand_total) FILTER (WHERE (s.sale_date AT TIME ZONE $2)::DATE = (ref.d - INTERVAL '1 day')::DATE), 0)::NUMERIC(18,2) AS yesterday_sales,
        COALESCE(SUM(s.grand_total) FILTER (
          WHERE (s.sale_date AT TIME ZONE $2)::DATE >= DATE_TRUNC('week', ref.d::TIMESTAMP)::DATE
            AND (s.sale_date AT TIME ZONE $2)::DATE <= ref.d
        ), 0)::NUMERIC(18,2) AS this_week_sales,
        COALESCE(SUM(s.grand_total) FILTER (
          WHERE (s.sale_date AT TIME ZONE $2)::DATE >= DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE
            AND (s.sale_date AT TIME ZONE $2)::DATE <= ref.d
        ), 0)::NUMERIC(18,2) AS this_month_sales,
        COALESCE(SUM(s.grand_total) FILTER (
          WHERE (s.sale_date AT TIME ZONE $2)::DATE >= (DATE_TRUNC('month', ref.d::TIMESTAMP) - INTERVAL '1 month')::DATE
            AND (s.sale_date AT TIME ZONE $2)::DATE < DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE
        ), 0)::NUMERIC(18,2) AS last_month_sales,
        COALESCE(SUM(s.grand_total) FILTER (
          WHERE (s.sale_date AT TIME ZONE $2)::DATE >= DATE_TRUNC('year', ref.d::TIMESTAMP)::DATE
            AND (s.sale_date AT TIME ZONE $2)::DATE <= ref.d
        ), 0)::NUMERIC(18,2) AS this_year_sales,
        COUNT(*) FILTER (
          WHERE ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $2)::DATE >= $3::DATE)
            AND ($${nextIdx}::DATE IS NULL OR (s.sale_date AT TIME ZONE $2)::DATE <= $${nextIdx}::DATE)
        )::INT AS total_invoices,
        COALESCE(SUM(s.grand_total) FILTER (
          WHERE ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $2)::DATE >= $3::DATE)
            AND ($${nextIdx}::DATE IS NULL OR (s.sale_date AT TIME ZONE $2)::DATE <= $${nextIdx}::DATE)
        ), 0)::NUMERIC(18,2) AS total_sales_amount,
        COUNT(*) FILTER (
          WHERE s.due_amount > 0
            AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $2)::DATE >= $3::DATE)
            AND ($${nextIdx}::DATE IS NULL OR (s.sale_date AT TIME ZONE $2)::DATE <= $${nextIdx}::DATE)
        )::INT AS pending_sales_invoices,
        COALESCE(SUM(s.due_amount) FILTER (
          WHERE s.due_amount > 0
            AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $2)::DATE >= $3::DATE)
            AND ($${nextIdx}::DATE IS NULL OR (s.sale_date AT TIME ZONE $2)::DATE <= $${nextIdx}::DATE)
        ), 0)::NUMERIC(18,2) AS pending_sales_amount
      FROM sales s
      CROSS JOIN ref
      WHERE ${scopeSql}
        AND s.status IN ${FINALIZED_SQL_LIST}
    `,
    [asOfDate, tz, fromDate, ...values, toDate]
  );

  return res.rows[0] || {};
};

export const fetchReturnsSummaryRow = async (filters = {}, db = null) => {
  const client = db || getPool();
  const tz = filters.timezone || DEFAULT_DASHBOARD_TIMEZONE;
  const asOfDate = filters.as_of_date || null;
  const fromDate = filters.from_date || null;
  const toDate = filters.to_date || null;

  const { scopeSql, values, nextIdx } = buildScopeFilter('sr', filters, 4);

  const res = await client.query(
    `
      WITH ref AS (
        SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d
      )
      SELECT
        COALESCE(SUM(sr.grand_total) FILTER (
          WHERE ($3::DATE IS NULL OR (sr.return_date AT TIME ZONE $2)::DATE >= $3::DATE)
            AND ($${nextIdx}::DATE IS NULL OR (sr.return_date AT TIME ZONE $2)::DATE <= $${nextIdx}::DATE)
        ), 0)::NUMERIC(18,2) AS sales_return_amount,
        COALESCE(SUM(sr.grand_total) FILTER (
          WHERE (sr.return_date AT TIME ZONE $2)::DATE = ref.d
        ), 0)::NUMERIC(18,2) AS today_return_amount,
        COALESCE(SUM(sr.grand_total) FILTER (
          WHERE (sr.return_date AT TIME ZONE $2)::DATE >= DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE
            AND (sr.return_date AT TIME ZONE $2)::DATE <= ref.d
        ), 0)::NUMERIC(18,2) AS this_month_return_amount
      FROM sales_returns sr
      CROSS JOIN ref
      WHERE ${scopeSql}
        AND sr.status = 'posted'
    `,
    [asOfDate, tz, fromDate, ...values, toDate]
  );

  return res.rows[0] || {};
};

export const fetchHeldBillsCountRow = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql, values } = buildScopeFilter('s', filters, 1);

  const res = await client.query(
    `
      SELECT COUNT(*) FILTER (WHERE s.status = 'held')::INT AS held_bills_count
      FROM sales s
      WHERE ${scopeSql}
    `,
    values
  );

  return res.rows[0] || { held_bills_count: 0 };
};

export const fetchDailySalesTrend = async (filters = {}, db = null) => {
  const client = db || getPool();
  const tz = filters.timezone || DEFAULT_DASHBOARD_TIMEZONE;
  const days = Math.max(1, Number(filters.days) || 30);
  const asOfDate = filters.as_of_date || null;
  const fromDate = filters.from_date || null;
  const toDate = filters.to_date || null;

  const { scopeSql: saleScope, values: saleVals } = buildScopeFilter('s', filters, 6);
  const retScope = buildScopeFilter('sr', filters, 6).scopeSql;

  const res = await client.query(
    `
      WITH bounds AS (
        SELECT
          COALESCE($2::DATE, COALESCE($4::DATE, (NOW() AT TIME ZONE $1)::DATE) - ($5::INT - 1)) AS start_d,
          COALESCE($3::DATE, COALESCE($4::DATE, (NOW() AT TIME ZONE $1)::DATE)) AS end_d
      ),
      days_series AS (
        SELECT generate_series(bounds.start_d, bounds.end_d, INTERVAL '1 day')::DATE AS sale_day
        FROM bounds
      ),
      daily_sales AS (
        SELECT
          (s.sale_date AT TIME ZONE $1)::DATE AS sale_day,
          COUNT(*)::INT AS invoice_count,
          COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) AS gross_sales
        FROM sales s
        CROSS JOIN bounds
        WHERE ${saleScope}
          AND s.status IN ${FINALIZED_SQL_LIST}
          AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN bounds.start_d AND bounds.end_d
        GROUP BY 1
      ),
      daily_returns AS (
        SELECT
          (sr.return_date AT TIME ZONE $1)::DATE AS return_day,
          COALESCE(SUM(sr.grand_total), 0)::NUMERIC(18,2) AS returns_amount
        FROM sales_returns sr
        CROSS JOIN bounds
        WHERE ${retScope}
          AND sr.status = 'posted'
          AND (sr.return_date AT TIME ZONE $1)::DATE BETWEEN bounds.start_d AND bounds.end_d
        GROUP BY 1
      )
      SELECT
        ds.sale_day,
        COALESCE(s.invoice_count, 0)::INT AS invoice_count,
        COALESCE(s.gross_sales, 0)::NUMERIC(18,2) AS gross_sales,
        COALESCE(r.returns_amount, 0)::NUMERIC(18,2) AS returns_amount
      FROM days_series ds
      LEFT JOIN daily_sales s ON ds.sale_day = s.sale_day
      LEFT JOIN daily_returns r ON ds.sale_day = r.return_day
      ORDER BY ds.sale_day ASC
    `,
    [tz, fromDate, toDate, asOfDate, days, ...saleVals]
  );

  return res.rows;
};

export const fetchMonthlySalesComparison = async (filters = {}, db = null) => {
  const client = db || getPool();
  const tz = filters.timezone || DEFAULT_DASHBOARD_TIMEZONE;
  const targetYear = Number(filters.year || new Date().getUTCFullYear());

  const { scopeSql, values } = buildScopeFilter('s', filters, 3);

  const res = await client.query(
    `
      SELECT
        EXTRACT(MONTH FROM (s.sale_date AT TIME ZONE $1))::INT AS month_num,
        COALESCE(SUM(s.grand_total) FILTER (
          WHERE EXTRACT(YEAR FROM (s.sale_date AT TIME ZONE $1))::INT = $2
        ), 0)::NUMERIC(18,2) AS current_year_sales,
        COALESCE(SUM(s.grand_total) FILTER (
          WHERE EXTRACT(YEAR FROM (s.sale_date AT TIME ZONE $1))::INT = ($2 - 1)
        ), 0)::NUMERIC(18,2) AS previous_year_sales,
        COUNT(*) FILTER (
          WHERE EXTRACT(YEAR FROM (s.sale_date AT TIME ZONE $1))::INT = $2
        )::INT AS current_invoice_count
      FROM sales s
      WHERE ${scopeSql}
        AND s.status IN ${FINALIZED_SQL_LIST}
        AND EXTRACT(YEAR FROM (s.sale_date AT TIME ZONE $1))::INT IN ($2, $2 - 1)
      GROUP BY 1
      ORDER BY 1 ASC
    `,
    [tz, targetYear, ...values]
  );

  return { targetYear, rows: res.rows };
};

export const fetchSalesByPaymentMethod = async (filters = {}, db = null) => {
  const client = db || getPool();
  const tz = filters.timezone || DEFAULT_DASHBOARD_TIMEZONE;
  const fromDate = filters.from_date || null;
  const toDate = filters.to_date || null;

  const { scopeSql, values, nextIdx } = buildScopeFilter('sp', filters, 4);
  const pmCompanyFilter =
    filters.company_id !== undefined && filters.company_id !== null
      ? `WHERE pm.company_id = $4`
      : '';

  const res = await client.query(
    `
      SELECT
        pm.id AS payment_method_id,
        pm.method_code,
        pm.method_name,
        pm.method_type,
        COUNT(sp.id)::INT AS transaction_count,
        COALESCE(SUM(sp.amount), 0)::NUMERIC(18,2) AS total_amount
      FROM payment_methods pm
      LEFT JOIN sales_payments sp
        ON sp.company_id = pm.company_id
       AND sp.payment_method_id = pm.id
       AND sp.status = 'posted'
       AND ${scopeSql}
       AND ($2::DATE IS NULL OR (sp.payment_date AT TIME ZONE $1)::DATE >= $2::DATE)
       AND ($3::DATE IS NULL OR (sp.payment_date AT TIME ZONE $1)::DATE <= $3::DATE)
       AND EXISTS (
         SELECT 1 FROM sales s
         WHERE s.company_id = sp.company_id
           AND s.id = sp.sale_id
           AND s.status IN ${FINALIZED_SQL_LIST}
       )
      ${pmCompanyFilter}
      GROUP BY pm.id, pm.method_code, pm.method_name, pm.method_type, pm.display_order
      HAVING COALESCE(SUM(sp.amount), 0) > 0 OR COUNT(sp.id) > 0 OR pm.is_active = TRUE
      ORDER BY total_amount DESC, pm.display_order ASC, pm.id ASC
    `,
    [tz, fromDate, toDate, ...values, ...(nextIdx ? [] : [])]
  );

  return res.rows;
};

export const fetchSalesByCategory = async (filters = {}, db = null) => {
  const client = db || getPool();
  const tz = filters.timezone || DEFAULT_DASHBOARD_TIMEZONE;
  const fromDate = filters.from_date || null;
  const toDate = filters.to_date || null;
  const includeEmpty = filters.include_empty === true || filters.include_empty === 'true';
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));

  const { scopeSql, values, nextIdx } = buildScopeFilter('s', filters, 4);
  const catCompanyFilter =
    filters.company_id !== undefined && filters.company_id !== null
      ? `WHERE c.company_id = $4 AND c.is_active = TRUE`
      : `WHERE c.is_active = TRUE`;
  const havingSql = includeEmpty ? '' : `HAVING COALESCE(SUM(si.line_total), 0) > 0`;

  const res = await client.query(
    `
      SELECT
        c.id AS category_id,
        c.category_code,
        c.category_name,
        COALESCE(SUM(si.quantity), 0)::NUMERIC(18,3) AS quantity_sold,
        COUNT(DISTINCT s.id)::INT AS invoice_count,
        COALESCE(SUM(si.line_total), 0)::NUMERIC(18,2) AS total_sales
      FROM categories c
      LEFT JOIN products p
        ON p.company_id = c.company_id AND p.category_id = c.id
      LEFT JOIN sales_items si
        ON si.company_id = p.company_id AND si.product_id = p.id
      LEFT JOIN sales s
        ON si.company_id = s.company_id
       AND si.sale_id = s.id
       AND ${scopeSql}
       AND s.status IN ${FINALIZED_SQL_LIST}
       AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
       AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)
      ${catCompanyFilter}
      GROUP BY c.id, c.category_code, c.category_name, c.display_order
      ${havingSql}
      ORDER BY total_sales DESC, c.display_order ASC, c.category_name ASC
      LIMIT $${nextIdx}
    `,
    [tz, fromDate, toDate, ...values, limit]
  );

  return res.rows;
};
