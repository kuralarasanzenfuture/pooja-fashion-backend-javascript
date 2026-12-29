import { getDatabasePool } from '../../../database/connection.js';
import { FINALIZED_SALE_STATUSES } from '../shared/reports.types.js';
import { buildScopeSql, formatDateOnly } from '../shared/reports.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const FINALIZED_SQL = `(${FINALIZED_SALE_STATUSES.map((s) => `'${s}'`).join(', ')})`;

const EFFECTIVE_SALE_TS_SQL = `
  CASE
    WHEN EXTRACT(HOUR FROM (s.sale_date AT TIME ZONE $1)) = 0
      AND EXTRACT(MINUTE FROM (s.sale_date AT TIME ZONE $1)) = 0
      AND s.created_at IS NOT NULL
    THEN COALESCE(s.posted_at, s.created_at)
    ELSE s.sale_date
  END
`;

const EFFECTIVE_RETURN_TS_SQL = `
  CASE
    WHEN EXTRACT(HOUR FROM (sr.return_date AT TIME ZONE $1)) = 0
      AND EXTRACT(MINUTE FROM (sr.return_date AT TIME ZONE $1)) = 0
      AND sr.created_at IS NOT NULL
    THEN sr.created_at
    ELSE sr.return_date
  END
`;

const fetchDailyIntradayTimeline = async (client, filters = {}, targetDate = null) => {
  if (!targetDate) {
    return { hourlyRows: [], eventRows: [] };
  }
  const { scopeSql: saleScope, values: saleVals } = buildScopeSql('s', filters, 3);
  const { scopeSql: retScope, values: retVals } = buildScopeSql('sr', filters, 3);

  const [hourlyRes, salesEventsRes, returnEventsRes] = await Promise.all([
    client.query(
      `
        WITH hr_sales AS (
          SELECT
            EXTRACT(HOUR FROM ((${EFFECTIVE_SALE_TS_SQL}) AT TIME ZONE $1))::INT AS hour_of_day,
            COUNT(*)::INT AS bill_count,
            COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) AS gross_sales,
            COALESCE(SUM(s.paid_amount), 0)::NUMERIC(18,2) AS paid_amount
          FROM sales s
          WHERE ${saleScope}
            AND s.status IN ${FINALIZED_SQL}
            AND (s.sale_date AT TIME ZONE $1)::DATE = $2::DATE
          GROUP BY 1
        ),
        hr_returns AS (
          SELECT
            EXTRACT(HOUR FROM ((${EFFECTIVE_RETURN_TS_SQL}) AT TIME ZONE $1))::INT AS hour_of_day,
            COUNT(*)::INT AS return_count,
            COALESCE(SUM(sr.grand_total), 0)::NUMERIC(18,2) AS returns_amount
          FROM sales_returns sr
          WHERE ${retScope}
            AND sr.status = 'posted'
            AND (sr.return_date AT TIME ZONE $1)::DATE = $2::DATE
          GROUP BY 1
        )
        SELECT
          gs.h AS hour_of_day,
          COALESCE(hs.bill_count, 0)::INT AS bill_count,
          COALESCE(hs.gross_sales, 0)::NUMERIC(18,2) AS gross_sales,
          COALESCE(hs.paid_amount, 0)::NUMERIC(18,2) AS paid_amount,
          COALESCE(hr.return_count, 0)::INT AS return_count,
          COALESCE(hr.returns_amount, 0)::NUMERIC(18,2) AS returns_amount,
          (COALESCE(hs.gross_sales, 0) - COALESCE(hr.returns_amount, 0))::NUMERIC(18,2) AS net_sales
        FROM generate_series(0, 23) AS gs(h)
        LEFT JOIN hr_sales hs ON hs.hour_of_day = gs.h
        LEFT JOIN hr_returns hr ON hr.hour_of_day = gs.h
        ORDER BY gs.h ASC
      `,
      [filters.timezone, targetDate, ...saleVals]
    ),
    client.query(
      `
        SELECT
          s.id,
          s.sale_number AS ref_number,
          s.invoice_number,
          s.sale_type,
          s.status,
          COALESCE(s.customer_name_snapshot, 'Walk-in Customer') AS customer_name,
          s.item_count::INT AS item_count,
          s.total_quantity::NUMERIC(18,3) AS total_quantity,
          s.grand_total::NUMERIC(18,2) AS gross_sales,
          0::NUMERIC(18,2) AS returns_amount,
          s.grand_total::NUMERIC(18,2) AS net_sales,
          s.paid_amount::NUMERIC(18,2) AS paid_amount,
          s.due_amount::NUMERIC(18,2) AS due_amount,
          TO_CHAR(((${EFFECTIVE_SALE_TS_SQL}) AT TIME ZONE $1), 'YYYY-MM-DD"T"HH24:MI:SS') AS local_ts,
          EXTRACT(HOUR FROM ((${EFFECTIVE_SALE_TS_SQL}) AT TIME ZONE $1))::INT AS hour_of_day,
          EXTRACT(MINUTE FROM ((${EFFECTIVE_SALE_TS_SQL}) AT TIME ZONE $1))::INT AS minute_of_hour,
          'sale' AS event_type
        FROM sales s
        WHERE ${saleScope}
          AND s.status IN ${FINALIZED_SQL}
          AND (s.sale_date AT TIME ZONE $1)::DATE = $2::DATE
        ORDER BY (${EFFECTIVE_SALE_TS_SQL}) ASC, s.id ASC
        LIMIT 300
      `,
      [filters.timezone, targetDate, ...saleVals]
    ),
    client.query(
      `
        SELECT
          sr.id,
          sr.return_number AS ref_number,
          NULL::TEXT AS invoice_number,
          'return' AS sale_type,
          sr.status,
          COALESCE(s.customer_name_snapshot, 'Walk-in Customer') AS customer_name,
          0::INT AS item_count,
          0::NUMERIC(18,3) AS total_quantity,
          0::NUMERIC(18,2) AS gross_sales,
          sr.grand_total::NUMERIC(18,2) AS returns_amount,
          (-sr.grand_total)::NUMERIC(18,2) AS net_sales,
          0::NUMERIC(18,2) AS paid_amount,
          0::NUMERIC(18,2) AS due_amount,
          TO_CHAR(((${EFFECTIVE_RETURN_TS_SQL}) AT TIME ZONE $1), 'YYYY-MM-DD"T"HH24:MI:SS') AS local_ts,
          EXTRACT(HOUR FROM ((${EFFECTIVE_RETURN_TS_SQL}) AT TIME ZONE $1))::INT AS hour_of_day,
          EXTRACT(MINUTE FROM ((${EFFECTIVE_RETURN_TS_SQL}) AT TIME ZONE $1))::INT AS minute_of_hour,
          'return' AS event_type
        FROM sales_returns sr
        LEFT JOIN sales s ON s.company_id = sr.company_id AND s.id = sr.original_sale_id
        WHERE ${retScope}
          AND sr.status = 'posted'
          AND (sr.return_date AT TIME ZONE $1)::DATE = $2::DATE
        ORDER BY (${EFFECTIVE_RETURN_TS_SQL}) ASC, sr.id ASC
        LIMIT 200
      `,
      [filters.timezone, targetDate, ...retVals]
    ),
  ]);

  const eventRows = [...salesEventsRes.rows, ...returnEventsRes.rows].sort((a, b) =>
    String(a.local_ts || '').localeCompare(String(b.local_ts || ''))
  );

  return {
    hourlyRows: hourlyRes.rows,
    eventRows,
  };
};

export const fetchDailySalesReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: saleScope, values: scopeVals } = buildScopeSql('s', filters, 4);
  const retScope = buildScopeSql('sr', filters, 4).scopeSql;

  const baseCte = `
    WITH daily_sales AS (
      SELECT
        (s.sale_date AT TIME ZONE $1)::DATE AS report_date,
        COUNT(*)::INT AS invoice_count,
        COUNT(*) FILTER (WHERE s.sale_type = 'pos')::INT AS pos_bill_count,
        COUNT(*) FILTER (WHERE s.sale_type = 'invoice')::INT AS tax_invoice_count,
        COALESCE(SUM(s.total_quantity), 0)::NUMERIC(18,3) AS total_quantity,
        COALESCE(SUM(s.subtotal), 0)::NUMERIC(18,2) AS subtotal,
        COALESCE(SUM(s.item_discount_amount + s.bill_discount_amount), 0)::NUMERIC(18,2) AS discount_amount,
        COALESCE(SUM(s.taxable_amount), 0)::NUMERIC(18,2) AS taxable_amount,
        COALESCE(SUM(s.cgst_amount + s.sgst_amount + s.igst_amount + s.cess_amount), 0)::NUMERIC(18,2) AS tax_amount,
        COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) AS gross_sales,
        COALESCE(SUM(s.paid_amount), 0)::NUMERIC(18,2) AS paid_amount,
        COALESCE(SUM(s.due_amount), 0)::NUMERIC(18,2) AS due_amount
      FROM sales s
      WHERE ${saleScope}
        AND s.status IN ${FINALIZED_SQL}
        AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
        AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)
      GROUP BY 1
    ),
    daily_returns AS (
      SELECT
        (sr.return_date AT TIME ZONE $1)::DATE AS report_date,
        COUNT(*)::INT AS return_count,
        COALESCE(SUM(sr.grand_total), 0)::NUMERIC(18,2) AS returns_amount
      FROM sales_returns sr
      WHERE ${retScope}
        AND sr.status = 'posted'
        AND ($2::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE >= $2::DATE)
        AND ($3::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE <= $3::DATE)
      GROUP BY 1
    ),
    combined AS (
      SELECT
        COALESCE(ds.report_date, dr.report_date) AS report_date,
        COALESCE(ds.invoice_count, 0)::INT AS invoice_count,
        COALESCE(ds.pos_bill_count, 0)::INT AS pos_bill_count,
        COALESCE(ds.tax_invoice_count, 0)::INT AS tax_invoice_count,
        COALESCE(ds.total_quantity, 0)::NUMERIC(18,3) AS total_quantity,
        COALESCE(ds.subtotal, 0)::NUMERIC(18,2) AS subtotal,
        COALESCE(ds.discount_amount, 0)::NUMERIC(18,2) AS discount_amount,
        COALESCE(ds.taxable_amount, 0)::NUMERIC(18,2) AS taxable_amount,
        COALESCE(ds.tax_amount, 0)::NUMERIC(18,2) AS tax_amount,
        COALESCE(ds.gross_sales, 0)::NUMERIC(18,2) AS gross_sales,
        COALESCE(dr.return_count, 0)::INT AS return_count,
        COALESCE(dr.returns_amount, 0)::NUMERIC(18,2) AS returns_amount,
        (COALESCE(ds.gross_sales, 0) - COALESCE(dr.returns_amount, 0))::NUMERIC(18,2) AS net_sales,
        COALESCE(ds.paid_amount, 0)::NUMERIC(18,2) AS paid_amount,
        COALESCE(ds.due_amount, 0)::NUMERIC(18,2) AS due_amount
      FROM daily_sales ds
      FULL OUTER JOIN daily_returns dr ON ds.report_date = dr.report_date
    )
  `;

  const baseParams = [filters.timezone, filters.from_date, filters.to_date, ...scopeVals];
  const sortDir =
    String(filters.sortOrder || filters.sort_order || 'desc').toUpperCase() === 'ASC'
      ? 'ASC'
      : 'DESC';

  const summaryRes = await client.query(
    `
      ${baseCte}
      SELECT
        COUNT(*)::INT AS total_days,
        MIN(report_date) AS earliest_report_date,
        MAX(report_date) AS latest_report_date,
        COALESCE(SUM(invoice_count), 0)::INT AS total_invoices,
        COALESCE(SUM(total_quantity), 0)::NUMERIC(18,3) AS total_quantity,
        COALESCE(SUM(subtotal), 0)::NUMERIC(18,2) AS total_subtotal,
        COALESCE(SUM(discount_amount), 0)::NUMERIC(18,2) AS total_discount,
        COALESCE(SUM(taxable_amount), 0)::NUMERIC(18,2) AS total_taxable,
        COALESCE(SUM(tax_amount), 0)::NUMERIC(18,2) AS total_tax,
        COALESCE(SUM(gross_sales), 0)::NUMERIC(18,2) AS total_gross_sales,
        COALESCE(SUM(return_count), 0)::INT AS total_returns,
        COALESCE(SUM(returns_amount), 0)::NUMERIC(18,2) AS total_returns_amount,
        COALESCE(SUM(net_sales), 0)::NUMERIC(18,2) AS total_net_sales,
        COALESCE(SUM(paid_amount), 0)::NUMERIC(18,2) AS total_paid_amount,
        COALESCE(SUM(due_amount), 0)::NUMERIC(18,2) AS total_due_amount
      FROM combined
    `,
    baseParams
  );

  const pIdx = baseParams.length + 1;
  const [rowsRes, dailySeriesRes] = await Promise.all([
    client.query(
      `
        ${baseCte}
        SELECT *
        FROM combined
        ORDER BY report_date ${sortDir}
        LIMIT $${pIdx} OFFSET $${pIdx + 1}
      `,
      [...baseParams, filters.limit, filters.offset]
    ),
    client.query(
      `
        ${baseCte}
        SELECT report_date, invoice_count, gross_sales, returns_amount, net_sales, paid_amount
        FROM combined
        ORDER BY report_date ASC
        LIMIT 120
      `,
      baseParams
    ),
  ]);

  const summary = summaryRes.rows[0] || {};
  const latestDateStr = summary.latest_report_date ? formatDateOnly(summary.latest_report_date) : null;
  const targetDate = filters.focus_date || filters.to_date || latestDateStr || null;
  const targetYear = targetDate ? Number(targetDate.slice(0, 4)) : new Date().getFullYear();

  const [intraday, monthlyRows] = await Promise.all([
    fetchDailyIntradayTimeline(client, filters, targetDate),
    fetchMonthlySalesReport(
      { ...filters, year: targetYear, from_date: null, to_date: null },
      client
    ),
  ]);

  return {
    rows: rowsRes.rows,
    total: Number(summary.total_days || 0),
    summary,
    targetDate,
    targetYear,
    dailySeriesRows: dailySeriesRes.rows,
    monthlyRows,
    hourlyRows: intraday.hourlyRows,
    eventRows: intraday.eventRows,
  };
};

export const fetchMonthlySalesReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const targetYear = filters.year ? Number(filters.year) : null;
  const { scopeSql: saleScope, values: scopeVals } = buildScopeSql('s', filters, 5);
  const retScope = buildScopeSql('sr', filters, 5).scopeSql;

  const res = await client.query(
    `
      WITH monthly_sales AS (
        SELECT
          EXTRACT(YEAR FROM (s.sale_date AT TIME ZONE $1))::INT AS yr,
          EXTRACT(MONTH FROM (s.sale_date AT TIME ZONE $1))::INT AS mo,
          COUNT(*)::INT AS invoice_count,
          COALESCE(SUM(s.total_quantity), 0)::NUMERIC(18,3) AS total_quantity,
          COALESCE(SUM(s.subtotal), 0)::NUMERIC(18,2) AS subtotal,
          COALESCE(SUM(s.item_discount_amount + s.bill_discount_amount), 0)::NUMERIC(18,2) AS discount_amount,
          COALESCE(SUM(s.taxable_amount), 0)::NUMERIC(18,2) AS taxable_amount,
          COALESCE(SUM(s.cgst_amount + s.sgst_amount + s.igst_amount + s.cess_amount), 0)::NUMERIC(18,2) AS tax_amount,
          COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) AS gross_sales,
          COALESCE(SUM(s.paid_amount), 0)::NUMERIC(18,2) AS paid_amount,
          COALESCE(SUM(s.due_amount), 0)::NUMERIC(18,2) AS due_amount
        FROM sales s
        WHERE ${saleScope}
          AND s.status IN ${FINALIZED_SQL}
          AND ($2::INT IS NULL OR EXTRACT(YEAR FROM (s.sale_date AT TIME ZONE $1))::INT = $2)
          AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $3::DATE)
          AND ($4::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $4::DATE)
        GROUP BY 1, 2
      ),
      monthly_returns AS (
        SELECT
          EXTRACT(YEAR FROM (sr.return_date AT TIME ZONE $1))::INT AS yr,
          EXTRACT(MONTH FROM (sr.return_date AT TIME ZONE $1))::INT AS mo,
          COUNT(*)::INT AS return_count,
          COALESCE(SUM(sr.grand_total), 0)::NUMERIC(18,2) AS returns_amount
        FROM sales_returns sr
        WHERE ${retScope}
          AND sr.status = 'posted'
          AND ($2::INT IS NULL OR EXTRACT(YEAR FROM (sr.return_date AT TIME ZONE $1))::INT = $2)
          AND ($3::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE >= $3::DATE)
          AND ($4::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE <= $4::DATE)
        GROUP BY 1, 2
      )
      SELECT
        COALESCE(ms.yr, mr.yr) AS year,
        COALESCE(ms.mo, mr.mo) AS month_number,
        COALESCE(ms.invoice_count, 0)::INT AS invoice_count,
        COALESCE(ms.total_quantity, 0)::NUMERIC(18,3) AS total_quantity,
        COALESCE(ms.subtotal, 0)::NUMERIC(18,2) AS subtotal,
        COALESCE(ms.discount_amount, 0)::NUMERIC(18,2) AS discount_amount,
        COALESCE(ms.taxable_amount, 0)::NUMERIC(18,2) AS taxable_amount,
        COALESCE(ms.tax_amount, 0)::NUMERIC(18,2) AS tax_amount,
        COALESCE(ms.gross_sales, 0)::NUMERIC(18,2) AS gross_sales,
        COALESCE(mr.return_count, 0)::INT AS return_count,
        COALESCE(mr.returns_amount, 0)::NUMERIC(18,2) AS returns_amount,
        (COALESCE(ms.gross_sales, 0) - COALESCE(mr.returns_amount, 0))::NUMERIC(18,2) AS net_sales,
        COALESCE(ms.paid_amount, 0)::NUMERIC(18,2) AS paid_amount,
        COALESCE(ms.due_amount, 0)::NUMERIC(18,2) AS due_amount
      FROM monthly_sales ms
      FULL OUTER JOIN monthly_returns mr ON ms.yr = mr.yr AND ms.mo = mr.mo
      ORDER BY year ASC, month_number ASC
    `,
    [filters.timezone, targetYear, filters.from_date, filters.to_date, ...scopeVals]
  );

  return res.rows;
};

export const fetchSalesByProductReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: saleScope, values: baseVals, nextIdx } = buildScopeSql('s', filters, 4);
  const retScope = buildScopeSql('sr', filters, 4).scopeSql;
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
    extraConds.push(
      `(p.product_name ILIKE $${idx} OR p.product_code ILIKE $${idx} OR COALESCE(c.category_name, '') ILIKE $${idx})`
    );
    extraVals.push(`%${filters.search}%`);
    idx++;
  }

  const extraSql = extraConds.length ? `AND ${extraConds.join(' AND ')}` : '';
  const allParams = [filters.timezone, filters.from_date, filters.to_date, ...baseVals, ...extraVals];

  const baseCte = `
    WITH ret_by_product AS (
      SELECT
        sri.product_id,
        COALESCE(SUM(sri.return_quantity), 0)::NUMERIC(18,3) AS returned_quantity,
        COALESCE(SUM(sri.line_total), 0)::NUMERIC(18,2) AS returned_amount
      FROM sales_return_items sri
      JOIN sales_returns sr ON sr.company_id = sri.company_id AND sr.id = sri.sales_return_id
      WHERE ${retScope}
        AND sr.status = 'posted'
        AND ($2::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE >= $2::DATE)
        AND ($3::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE <= $3::DATE)
      GROUP BY sri.product_id
    ),
    agg AS (
      SELECT
        p.id AS product_id,
        p.product_code,
        p.product_name,
        p.category_id,
        c.category_name,
        p.brand_id,
        br.brand_name,
        COUNT(DISTINCT s.id)::INT AS invoice_count,
        COALESCE(SUM(si.quantity), 0)::NUMERIC(18,3) AS quantity_sold,
        COALESCE(MAX(rbp.returned_quantity), 0)::NUMERIC(18,3) AS returned_quantity,
        (COALESCE(SUM(si.quantity), 0) - COALESCE(MAX(rbp.returned_quantity), 0))::NUMERIC(18,3) AS net_quantity,
        COALESCE(SUM(si.gross_amount), 0)::NUMERIC(18,2) AS gross_amount,
        COALESCE(SUM(si.discount_amount), 0)::NUMERIC(18,2) AS discount_amount,
        COALESCE(SUM(si.taxable_amount), 0)::NUMERIC(18,2) AS taxable_amount,
        COALESCE(SUM(si.cgst_amount + si.sgst_amount + si.igst_amount), 0)::NUMERIC(18,2) AS tax_amount,
        COALESCE(SUM(si.line_total), 0)::NUMERIC(18,2) AS total_sales,
        COALESCE(MAX(rbp.returned_amount), 0)::NUMERIC(18,2) AS returned_amount,
        COALESCE(SUM(si.quantity * si.unit_cost), 0)::NUMERIC(18,2) AS cost_amount,
        (COALESCE(SUM(si.taxable_amount), 0) - COALESCE(SUM(si.quantity * si.unit_cost), 0))::NUMERIC(18,2) AS gross_profit
      FROM sales_items si
      JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
      JOIN products p ON p.company_id = si.company_id AND p.id = si.product_id
      LEFT JOIN categories c ON c.company_id = p.company_id AND c.id = p.category_id
      LEFT JOIN brands br ON br.company_id = p.company_id AND br.id = p.brand_id
      LEFT JOIN ret_by_product rbp ON rbp.product_id = p.id
      WHERE ${saleScope}
        AND s.status IN ${FINALIZED_SQL}
        AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
        AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)
        ${extraSql}
      GROUP BY p.id, p.product_code, p.product_name, p.category_id, c.category_name, p.brand_id, br.brand_name
    )
  `;

  const summaryRes = await client.query(
    `
      ${baseCte}
      SELECT
        COUNT(*)::INT AS total_products,
        COALESCE(SUM(quantity_sold), 0)::NUMERIC(18,3) AS total_quantity_sold,
        COALESCE(SUM(returned_quantity), 0)::NUMERIC(18,3) AS total_returned_quantity,
        COALESCE(SUM(taxable_amount), 0)::NUMERIC(18,2) AS total_taxable,
        COALESCE(SUM(tax_amount), 0)::NUMERIC(18,2) AS total_tax,
        COALESCE(SUM(total_sales), 0)::NUMERIC(18,2) AS total_sales,
        COALESCE(SUM(cost_amount), 0)::NUMERIC(18,2) AS total_cost,
        COALESCE(SUM(gross_profit), 0)::NUMERIC(18,2) AS total_gross_profit
      FROM agg
    `,
    allParams
  );

  const pIdx = allParams.length + 1;
  const rowsRes = await client.query(
    `
      ${baseCte}
      SELECT *
      FROM agg
      ORDER BY total_sales DESC, quantity_sold DESC
      LIMIT $${pIdx} OFFSET $${pIdx + 1}
    `,
    [...allParams, filters.limit, filters.offset]
  );

  const summary = summaryRes.rows[0] || {};
  return {
    rows: rowsRes.rows,
    total: Number(summary.total_products || 0),
    summary,
  };
};

export const fetchSalesByCategoryReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: saleScope, values: baseVals, nextIdx } = buildScopeSql('s', filters, 4);
  const extraConds = [];
  const extraVals = [];
  let idx = nextIdx;

  if (filters.category_id) {
    extraConds.push(`c.id = $${idx++}`);
    extraVals.push(filters.category_id);
  }
  if (filters.search) {
    extraConds.push(`(c.category_name ILIKE $${idx} OR c.category_code ILIKE $${idx})`);
    extraVals.push(`%${filters.search}%`);
    idx++;
  }
  const extraSql = extraConds.length ? `AND ${extraConds.join(' AND ')}` : '';
  const params = [filters.timezone, filters.from_date, filters.to_date, ...baseVals, ...extraVals];

  const res = await client.query(
    `
      SELECT
        c.id AS category_id,
        c.category_code,
        c.category_name,
        COUNT(DISTINCT p.id)::INT AS product_count,
        COUNT(DISTINCT s.id)::INT AS invoice_count,
        COALESCE(SUM(si.quantity), 0)::NUMERIC(18,3) AS quantity_sold,
        COALESCE(SUM(si.discount_amount), 0)::NUMERIC(18,2) AS discount_amount,
        COALESCE(SUM(si.taxable_amount), 0)::NUMERIC(18,2) AS taxable_amount,
        COALESCE(SUM(si.cgst_amount + si.sgst_amount + si.igst_amount), 0)::NUMERIC(18,2) AS tax_amount,
        COALESCE(SUM(si.line_total), 0)::NUMERIC(18,2) AS total_sales,
        COALESCE(SUM(si.quantity * si.unit_cost), 0)::NUMERIC(18,2) AS cost_amount,
        (COALESCE(SUM(si.taxable_amount), 0) - COALESCE(SUM(si.quantity * si.unit_cost), 0))::NUMERIC(18,2) AS gross_profit
      FROM sales_items si
      JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
      JOIN products p ON p.company_id = si.company_id AND p.id = si.product_id
      JOIN categories c ON c.company_id = p.company_id AND c.id = p.category_id
      WHERE ${saleScope}
        AND s.status IN ${FINALIZED_SQL}
        AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
        AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)
        ${extraSql}
      GROUP BY c.id, c.category_code, c.category_name
      ORDER BY total_sales DESC, quantity_sold DESC
    `,
    params
  );

  return res.rows;
};

export const fetchSalesByBrandReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: saleScope, values: baseVals, nextIdx } = buildScopeSql('s', filters, 4);
  const extraConds = [];
  const extraVals = [];
  let idx = nextIdx;

  if (filters.brand_id) {
    extraConds.push(`br.id = $${idx++}`);
    extraVals.push(filters.brand_id);
  }
  if (filters.search) {
    extraConds.push(`(COALESCE(br.brand_name, 'Unbranded') ILIKE $${idx} OR COALESCE(br.brand_code, '') ILIKE $${idx})`);
    extraVals.push(`%${filters.search}%`);
    idx++;
  }
  const extraSql = extraConds.length ? `AND ${extraConds.join(' AND ')}` : '';
  const params = [filters.timezone, filters.from_date, filters.to_date, ...baseVals, ...extraVals];

  const res = await client.query(
    `
      SELECT
        br.id AS brand_id,
        COALESCE(br.brand_code, 'UNBRANDED') AS brand_code,
        COALESCE(br.brand_name, 'Unbranded') AS brand_name,
        COUNT(DISTINCT p.id)::INT AS product_count,
        COUNT(DISTINCT s.id)::INT AS invoice_count,
        COALESCE(SUM(si.quantity), 0)::NUMERIC(18,3) AS quantity_sold,
        COALESCE(SUM(si.discount_amount), 0)::NUMERIC(18,2) AS discount_amount,
        COALESCE(SUM(si.taxable_amount), 0)::NUMERIC(18,2) AS taxable_amount,
        COALESCE(SUM(si.cgst_amount + si.sgst_amount + si.igst_amount), 0)::NUMERIC(18,2) AS tax_amount,
        COALESCE(SUM(si.line_total), 0)::NUMERIC(18,2) AS total_sales,
        COALESCE(SUM(si.quantity * si.unit_cost), 0)::NUMERIC(18,2) AS cost_amount,
        (COALESCE(SUM(si.taxable_amount), 0) - COALESCE(SUM(si.quantity * si.unit_cost), 0))::NUMERIC(18,2) AS gross_profit
      FROM sales_items si
      JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
      JOIN products p ON p.company_id = si.company_id AND p.id = si.product_id
      LEFT JOIN brands br ON br.company_id = p.company_id AND br.id = p.brand_id
      WHERE ${saleScope}
        AND s.status IN ${FINALIZED_SQL}
        AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
        AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)
        ${extraSql}
      GROUP BY br.id, br.brand_code, br.brand_name
      ORDER BY total_sales DESC, quantity_sold DESC
    `,
    params
  );

  return res.rows;
};

export const fetchSalesByEmployeeReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: saleScope, values: baseVals, nextIdx } = buildScopeSql('s', filters, 4);
  const extraConds = [];
  const extraVals = [];
  let idx = nextIdx;

  if (filters.employee_id) {
    extraConds.push(`e.id = $${idx++}`);
    extraVals.push(filters.employee_id);
  }
  if (filters.user_id) {
    extraConds.push(`u.id = $${idx++}`);
    extraVals.push(filters.user_id);
  }
  if (filters.search) {
    extraConds.push(`(
      COALESCE(e.employee_code, '') ILIKE $${idx}
      OR COALESCE(e.first_name, '') ILIKE $${idx}
      OR COALESCE(e.last_name, '') ILIKE $${idx}
      OR COALESCE(u.username, '') ILIKE $${idx}
    )`);
    extraVals.push(`%${filters.search}%`);
    idx++;
  }
  const extraSql = extraConds.length ? `AND ${extraConds.join(' AND ')}` : '';
  const params = [filters.timezone, filters.from_date, filters.to_date, ...baseVals, ...extraVals];

  const res = await client.query(
    `
      SELECT
        u.id AS user_id,
        e.id AS employee_id,
        e.employee_code,
        COALESCE(
          NULLIF(BTRIM(CONCAT_WS(' ', e.first_name, e.middle_name, e.last_name)), ''),
          u.username,
          'POS Counter / Unassigned'
        ) AS employee_name,
        u.username,
        COUNT(DISTINCT s.id)::INT AS invoice_count,
        COALESCE(SUM(s.total_quantity), 0)::NUMERIC(18,3) AS total_quantity,
        COALESCE(SUM(s.item_discount_amount + s.bill_discount_amount), 0)::NUMERIC(18,2) AS discount_amount,
        COALESCE(SUM(s.taxable_amount), 0)::NUMERIC(18,2) AS taxable_amount,
        COALESCE(SUM(s.cgst_amount + s.sgst_amount + s.igst_amount + s.cess_amount), 0)::NUMERIC(18,2) AS tax_amount,
        COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) AS total_sales,
        COALESCE(SUM(s.paid_amount), 0)::NUMERIC(18,2) AS paid_amount
      FROM sales s
      LEFT JOIN pos_register_sessions prs
        ON prs.company_id = s.company_id AND prs.id = s.pos_session_id
      LEFT JOIN users u
        ON u.id = COALESCE(s.posted_by, s.created_by, prs.cashier_user_id)
      LEFT JOIN employees e
        ON e.company_id = s.company_id AND e.user_id = u.id
      WHERE ${saleScope}
        AND s.status IN ${FINALIZED_SQL}
        AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
        AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)
        ${extraSql}
      GROUP BY u.id, e.id, e.employee_code, e.first_name, e.middle_name, e.last_name, u.username
      ORDER BY total_sales DESC, invoice_count DESC
    `,
    params
  );

  return res.rows;
};

export const fetchSalesByPaymentMethodReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: payScope, values: baseVals } = buildScopeSql('sp', filters, 4);
  const refScope = buildScopeSql('srr', filters, 4).scopeSql;
  const pmCond = filters.company_id ? `WHERE pm.company_id = $4` : '';

  const res = await client.query(
    `
      WITH pay_agg AS (
        SELECT
          sp.payment_method_id,
          COUNT(*)::INT AS payment_count,
          COALESCE(SUM(sp.amount), 0)::NUMERIC(18,2) AS collected_amount
        FROM sales_payments sp
        JOIN sales s ON s.company_id = sp.company_id AND s.id = sp.sale_id
        WHERE ${payScope}
          AND sp.status = 'posted'
          AND s.status IN ${FINALIZED_SQL}
          AND ($2::DATE IS NULL OR (sp.payment_date AT TIME ZONE $1)::DATE >= $2::DATE)
          AND ($3::DATE IS NULL OR (sp.payment_date AT TIME ZONE $1)::DATE <= $3::DATE)
        GROUP BY sp.payment_method_id
      ),
      refund_agg AS (
        SELECT
          srr.payment_method_id,
          COUNT(*)::INT AS refund_count,
          COALESCE(SUM(srr.refund_amount), 0)::NUMERIC(18,2) AS refunded_amount
        FROM sales_return_refunds srr
        WHERE ${refScope}
          AND srr.status = 'posted'
          AND ($2::DATE IS NULL OR (srr.refund_date AT TIME ZONE $1)::DATE >= $2::DATE)
          AND ($3::DATE IS NULL OR (srr.refund_date AT TIME ZONE $1)::DATE <= $3::DATE)
        GROUP BY srr.payment_method_id
      )
      SELECT
        pm.id AS payment_method_id,
        pm.method_code,
        pm.method_name,
        pm.method_type,
        COALESCE(pa.payment_count, 0)::INT AS transaction_count,
        COALESCE(pa.collected_amount, 0)::NUMERIC(18,2) AS collected_amount,
        COALESCE(ra.refund_count, 0)::INT AS refund_count,
        COALESCE(ra.refunded_amount, 0)::NUMERIC(18,2) AS refunded_amount,
        (COALESCE(pa.collected_amount, 0) - COALESCE(ra.refunded_amount, 0))::NUMERIC(18,2) AS net_amount
      FROM payment_methods pm
      LEFT JOIN pay_agg pa ON pa.payment_method_id = pm.id
      LEFT JOIN refund_agg ra ON ra.payment_method_id = pm.id
      ${pmCond}
      ORDER BY net_amount DESC, collected_amount DESC, pm.display_order ASC, pm.id ASC
    `,
    [filters.timezone, filters.from_date, filters.to_date, ...baseVals]
  );

  return res.rows;
};
