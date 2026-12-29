import { getDatabasePool } from '../../../database/connection.js';
import { FINALIZED_SALE_STATUSES } from '../shared/analysis.types.js';
import { buildScopeSql } from '../shared/analysis.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const FINALIZED_SQL = `(${FINALIZED_SALE_STATUSES.map((s) => `'${s}'`).join(', ')})`;

const addSaleTypeCond = (filters, alias, idx, extraVals) => {
  if (filters.sale_type && filters.sale_type !== 'all') {
    extraVals.push(filters.sale_type);
    return { sql: `AND ${alias}.sale_type = $${idx}`, nextIdx: idx + 1 };
  }
  return { sql: '', nextIdx: idx };
};

export const fetchSalesKpiComparison = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: sScope, values: baseVals, nextIdx } = buildScopeSql('s', filters, 6);
  const srScope = buildScopeSql('sr', filters, 6).scopeSql;
  const extraVals = [];
  const saleTypeCond = addSaleTypeCond(filters, 's', nextIdx, extraVals);
  const params = [
    filters.timezone,
    filters.from_date,
    filters.to_date,
    filters.prev_from_date,
    filters.prev_to_date,
    ...baseVals,
    ...extraVals,
  ];

  const res = await client.query(
    `
      SELECT
        COUNT(*) FILTER (WHERE (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE)::INT AS curr_invoices,
        COUNT(*) FILTER (WHERE s.sale_type = 'pos' AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE)::INT AS curr_pos_invoices,
        COUNT(*) FILTER (WHERE s.sale_type = 'invoice' AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE)::INT AS curr_tax_invoices,
        COALESCE(SUM(s.total_quantity) FILTER (WHERE (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE), 0)::NUMERIC(18,3) AS curr_units,
        COALESCE(SUM(s.subtotal) FILTER (WHERE (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE), 0)::NUMERIC(18,2) AS curr_subtotal,
        COALESCE(SUM(s.item_discount_amount + s.bill_discount_amount) FILTER (WHERE (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE), 0)::NUMERIC(18,2) AS curr_discount,
        COALESCE(SUM(s.taxable_amount) FILTER (WHERE (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE), 0)::NUMERIC(18,2) AS curr_taxable,
        COALESCE(SUM(s.cgst_amount + s.sgst_amount + s.igst_amount + s.cess_amount) FILTER (WHERE (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE), 0)::NUMERIC(18,2) AS curr_tax,
        COALESCE(SUM(s.grand_total) FILTER (WHERE (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE), 0)::NUMERIC(18,2) AS curr_gross_sales,
        COALESCE(SUM(s.paid_amount) FILTER (WHERE (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE), 0)::NUMERIC(18,2) AS curr_paid,
        COALESCE(SUM(s.due_amount) FILTER (WHERE (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE), 0)::NUMERIC(18,2) AS curr_due,

        COUNT(*) FILTER (WHERE (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $4::DATE AND $5::DATE)::INT AS prev_invoices,
        COALESCE(SUM(s.total_quantity) FILTER (WHERE (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $4::DATE AND $5::DATE), 0)::NUMERIC(18,3) AS prev_units,
        COALESCE(SUM(s.item_discount_amount + s.bill_discount_amount) FILTER (WHERE (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $4::DATE AND $5::DATE), 0)::NUMERIC(18,2) AS prev_discount,
        COALESCE(SUM(s.grand_total) FILTER (WHERE (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $4::DATE AND $5::DATE), 0)::NUMERIC(18,2) AS prev_gross_sales,

        (SELECT COALESCE(SUM(sr.grand_total), 0)::NUMERIC(18,2)
          FROM sales_returns sr
          WHERE ${srScope} AND sr.status = 'posted'
            AND (sr.return_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE) AS curr_returns_amount,
        (SELECT COUNT(*)::INT
          FROM sales_returns sr
          WHERE ${srScope} AND sr.status = 'posted'
            AND (sr.return_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE) AS curr_return_count,
        (SELECT COALESCE(SUM(sr.grand_total), 0)::NUMERIC(18,2)
          FROM sales_returns sr
          WHERE ${srScope} AND sr.status = 'posted'
            AND (sr.return_date AT TIME ZONE $1)::DATE BETWEEN $4::DATE AND $5::DATE) AS prev_returns_amount
      FROM sales s
      WHERE ${sScope}
        AND s.status IN ${FINALIZED_SQL}
        ${saleTypeCond.sql}
        AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $4::DATE AND $3::DATE
    `,
    params
  );

  return res.rows[0] || {};
};

export const fetchSalesTrendSeries = async (filters = {}, db = null) => {
  const client = db || getPool();
  const gran = filters.granularity || 'day';
  const truncUnit = gran === 'month' ? 'month' : gran === 'week' ? 'week' : 'day';
  const { scopeSql: sScope, values: baseVals, nextIdx } = buildScopeSql('s', filters, 5);
  const srScope = buildScopeSql('sr', filters, 5).scopeSql;
  const extraVals = [];
  const saleTypeCond = addSaleTypeCond(filters, 's', nextIdx, extraVals);
  const params = [
    filters.timezone,
    filters.from_date,
    filters.to_date,
    truncUnit,
    ...baseVals,
    ...extraVals,
  ];

  const res = await client.query(
    `
      WITH sales_p AS (
        SELECT
          DATE_TRUNC($4, (s.sale_date AT TIME ZONE $1))::DATE AS period_start,
          COUNT(*)::INT AS invoice_count,
          COALESCE(SUM(s.total_quantity), 0)::NUMERIC(18,3) AS units_sold,
          COALESCE(SUM(s.item_discount_amount + s.bill_discount_amount), 0)::NUMERIC(18,2) AS discount_amount,
          COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) AS gross_sales
        FROM sales s
        WHERE ${sScope}
          AND s.status IN ${FINALIZED_SQL}
          ${saleTypeCond.sql}
          AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
        GROUP BY 1
      ),
      ret_p AS (
        SELECT
          DATE_TRUNC($4, (sr.return_date AT TIME ZONE $1))::DATE AS period_start,
          COALESCE(SUM(sr.grand_total), 0)::NUMERIC(18,2) AS returns_amount
        FROM sales_returns sr
        WHERE ${srScope}
          AND sr.status = 'posted'
          AND (sr.return_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
        GROUP BY 1
      )
      SELECT
        COALESCE(sp.period_start, rp.period_start) AS period_start,
        COALESCE(sp.invoice_count, 0)::INT AS invoice_count,
        COALESCE(sp.units_sold, 0)::NUMERIC(18,3) AS units_sold,
        COALESCE(sp.discount_amount, 0)::NUMERIC(18,2) AS discount_amount,
        COALESCE(sp.gross_sales, 0)::NUMERIC(18,2) AS gross_sales,
        COALESCE(rp.returns_amount, 0)::NUMERIC(18,2) AS returns_amount,
        (COALESCE(sp.gross_sales, 0) - COALESCE(rp.returns_amount, 0))::NUMERIC(18,2) AS net_sales
      FROM sales_p sp
      FULL OUTER JOIN ret_p rp ON sp.period_start = rp.period_start
      ORDER BY period_start ASC
    `,
    params
  );

  return res.rows;
};

export const fetchSalesPeakHoursAndWeekdays = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: sScope, values: baseVals, nextIdx } = buildScopeSql('s', filters, 4);
  const extraVals = [];
  const saleTypeCond = addSaleTypeCond(filters, 's', nextIdx, extraVals);
  const params = [filters.timezone, filters.from_date, filters.to_date, ...baseVals, ...extraVals];

  const whereSql = `
    WHERE ${sScope}
      AND s.status IN ${FINALIZED_SQL}
      ${saleTypeCond.sql}
      AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
  `;

  const [hourlyRes, weekdayRes] = await Promise.all([
    client.query(
      `
        SELECT
          EXTRACT(HOUR FROM (s.sale_date AT TIME ZONE $1))::INT AS hour_of_day,
          COUNT(*)::INT AS invoice_count,
          COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) AS gross_sales
        FROM sales s
        ${whereSql}
        GROUP BY 1
        ORDER BY 1 ASC
      `,
      params
    ),
    client.query(
      `
        SELECT
          EXTRACT(DOW FROM (s.sale_date AT TIME ZONE $1))::INT AS day_of_week,
          COUNT(*)::INT AS invoice_count,
          COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) AS gross_sales
        FROM sales s
        ${whereSql}
        GROUP BY 1
        ORDER BY 1 ASC
      `,
      params
    ),
  ]);

  return { hourly: hourlyRes.rows, weekday: weekdayRes.rows };
};

export const fetchSalesChannelsAndBranches = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: sScope, values: baseVals } = buildScopeSql('s', filters, 4);
  const spScope = buildScopeSql('sp', filters, 4).scopeSql;
  const params = [filters.timezone, filters.from_date, filters.to_date, ...baseVals];

  const [channelRes, branchRes, registerRes, paymentRes] = await Promise.all([
    client.query(
      `
        SELECT
          s.sale_type AS channel,
          COUNT(*)::INT AS invoice_count,
          COALESCE(SUM(s.total_quantity), 0)::NUMERIC(18,3) AS units_sold,
          COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) AS gross_sales
        FROM sales s
        WHERE ${sScope}
          AND s.status IN ${FINALIZED_SQL}
          AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
        GROUP BY s.sale_type
        ORDER BY gross_sales DESC
      `,
      params
    ),
    client.query(
      `
        SELECT
          b.id AS branch_id,
          b.branch_code,
          b.branch_name,
          COUNT(*)::INT AS invoice_count,
          COALESCE(SUM(s.total_quantity), 0)::NUMERIC(18,3) AS units_sold,
          COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) AS gross_sales
        FROM sales s
        JOIN branches b ON b.company_id = s.company_id AND b.id = s.branch_id
        WHERE ${sScope}
          AND s.status IN ${FINALIZED_SQL}
          AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
        GROUP BY b.id, b.branch_code, b.branch_name
        ORDER BY gross_sales DESC
      `,
      params
    ),
    client.query(
      `
        SELECT
          pr.id AS pos_register_id,
          pr.register_code,
          pr.register_name,
          COUNT(*)::INT AS invoice_count,
          COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) AS gross_sales
        FROM sales s
        JOIN pos_registers pr ON pr.company_id = s.company_id AND pr.id = s.pos_register_id
        WHERE ${sScope}
          AND s.status IN ${FINALIZED_SQL}
          AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
        GROUP BY pr.id, pr.register_code, pr.register_name
        ORDER BY gross_sales DESC
      `,
      params
    ),
    client.query(
      `
        SELECT
          pm.id AS payment_method_id,
          pm.method_code,
          pm.method_name,
          pm.method_type,
          COUNT(*)::INT AS transaction_count,
          COALESCE(SUM(sp.amount), 0)::NUMERIC(18,2) AS collected_amount
        FROM sales_payments sp
        JOIN sales s ON s.company_id = sp.company_id AND s.id = sp.sale_id
        JOIN payment_methods pm ON pm.company_id = sp.company_id AND pm.id = sp.payment_method_id
        WHERE ${spScope}
          AND sp.status = 'posted'
          AND s.status IN ${FINALIZED_SQL}
          AND (sp.payment_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
        GROUP BY pm.id, pm.method_code, pm.method_name, pm.method_type
        ORDER BY collected_amount DESC
      `,
      params
    ),
  ]);

  return {
    channels: channelRes.rows,
    branches: branchRes.rows,
    registers: registerRes.rows,
    payments: paymentRes.rows,
  };
};
