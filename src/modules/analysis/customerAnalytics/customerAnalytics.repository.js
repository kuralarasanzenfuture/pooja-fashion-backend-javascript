import { getDatabasePool } from '../../../database/connection.js';
import { FINALIZED_SALE_STATUSES } from '../shared/analysis.types.js';
import { buildScopeSql } from '../shared/analysis.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const FINALIZED_SQL = `(${FINALIZED_SALE_STATUSES.map((s) => `'${s}'`).join(', ')})`;

const addCustMasterFilters = (filters, alias, idxStart, vals) => {
  const conds = [];
  let idx = idxStart;
  if (filters.customer_group_id) {
    conds.push(`${alias}.customer_group_id = $${idx++}`);
    vals.push(filters.customer_group_id);
  }
  if (filters.customer_type && filters.customer_type !== 'all') {
    conds.push(`${alias}.customer_type = $${idx++}`);
    vals.push(filters.customer_type);
  }
  if (filters.search) {
    conds.push(`(${alias}.display_name ILIKE $${idx} OR ${alias}.customer_code ILIKE $${idx} OR COALESCE(${alias}.phone, '') ILIKE $${idx})`);
    vals.push(`%${filters.search}%`);
    idx++;
  }
  return {
    extraSql: conds.length ? `AND ${conds.join(' AND ')}` : '',
    nextIdx: idx,
  };
};

export const fetchCustomerKpisAndMix = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: sScope, values: baseVals } = buildScopeSql('s', filters, 4);
  const salesParams = [filters.timezone, filters.from_date, filters.to_date, ...baseVals];

  const cuVals = [];
  let cIdx = 1;
  const cuConds = [];
  if (filters.company_id !== null && filters.company_id !== undefined) {
    cuConds.push(`cu.company_id = $${cIdx++}`);
    cuVals.push(filters.company_id);
  }
  const masterExtra = addCustMasterFilters(filters, 'cu', cIdx, cuVals);
  const cuWhere = cuConds.length || masterExtra.extraSql
    ? `WHERE ${[...cuConds, masterExtra.extraSql ? masterExtra.extraSql.replace(/^AND /, '') : null].filter(Boolean).join(' AND ')}`
    : '';

  const recParams = [
    ...(filters.company_id !== null && filters.company_id !== undefined ? [filters.company_id] : []),
  ];
  const ctCompanySql = filters.company_id !== null && filters.company_id !== undefined
    ? `WHERE ct.company_id = $1`
    : '';

  const [masterSummaryRes, salesMixRes, groupRes, monthlyAcquisitionRes, receivableRes] =
    await Promise.all([
      client.query(
        `
          SELECT
            COUNT(*)::INT AS total_customers,
            COUNT(*) FILTER (WHERE cu.status = 'active')::INT AS active_customers,
            COUNT(*) FILTER (WHERE cu.customer_type = 'individual')::INT AS individual_customers,
            COUNT(*) FILTER (WHERE cu.customer_type = 'business')::INT AS business_customers,
            COALESCE(SUM(cu.credit_limit), 0)::NUMERIC(18,2) AS total_credit_limit
          FROM customers cu
          ${cuWhere}
        `,
        cuVals
      ),
      client.query(
        `
          WITH cust_orders AS (
            SELECT
              s.customer_id,
              COUNT(*)::INT AS order_count,
              COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) AS spend_amount
            FROM sales s
            WHERE ${sScope}
              AND s.status IN ${FINALIZED_SQL}
              AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
            GROUP BY s.customer_id
          )
          SELECT
            COUNT(*) FILTER (WHERE customer_id IS NOT NULL)::INT AS buying_registered_customers,
            COUNT(*) FILTER (WHERE customer_id IS NOT NULL AND order_count >= 2)::INT AS repeat_customers,
            COUNT(*) FILTER (WHERE customer_id IS NOT NULL AND order_count = 1)::INT AS one_time_customers,
            COALESCE(SUM(order_count) FILTER (WHERE customer_id IS NOT NULL), 0)::INT AS registered_invoice_count,
            COALESCE(SUM(spend_amount) FILTER (WHERE customer_id IS NOT NULL), 0)::NUMERIC(18,2) AS registered_sales_amount,
            COALESCE(SUM(order_count) FILTER (WHERE customer_id IS NULL), 0)::INT AS walkin_invoice_count,
            COALESCE(SUM(spend_amount) FILTER (WHERE customer_id IS NULL), 0)::NUMERIC(18,2) AS walkin_sales_amount
          FROM cust_orders
        `,
        salesParams
      ),
      client.query(
        `
          SELECT
            cg.id AS customer_group_id,
            COALESCE(cg.group_code, 'UNGROUPED') AS group_code,
            COALESCE(cg.group_name, 'General / Walk-in') AS group_name,
            COUNT(DISTINCT s.customer_id)::INT AS active_buyer_count,
            COUNT(s.id)::INT AS invoice_count,
            COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) AS gross_sales
          FROM sales s
          LEFT JOIN customers cu ON cu.company_id = s.company_id AND cu.id = s.customer_id
          LEFT JOIN customer_groups cg ON cg.company_id = cu.company_id AND cg.id = cu.customer_group_id
          WHERE ${sScope}
            AND s.status IN ${FINALIZED_SQL}
            AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
          GROUP BY cg.id, cg.group_code, cg.group_name
          ORDER BY gross_sales DESC
        `,
        salesParams
      ),
      client.query(
        `
          WITH reg_m AS (
            SELECT
              TO_CHAR(DATE_TRUNC('month', cu.created_at AT TIME ZONE $1), 'YYYY-MM') AS month_key,
              COUNT(*)::INT AS new_customers
            FROM customers cu
            WHERE ${filters.company_id !== null && filters.company_id !== undefined ? 'cu.company_id = $4' : '1=1'}
              AND (cu.created_at AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
            GROUP BY 1
          ),
          act_m AS (
            SELECT
              TO_CHAR(DATE_TRUNC('month', s.sale_date AT TIME ZONE $1), 'YYYY-MM') AS month_key,
              COUNT(DISTINCT s.customer_id) FILTER (WHERE s.customer_id IS NOT NULL)::INT AS active_buyers,
              COALESCE(SUM(s.grand_total) FILTER (WHERE s.customer_id IS NOT NULL), 0)::NUMERIC(18,2) AS registered_revenue,
              COALESCE(SUM(s.grand_total) FILTER (WHERE s.customer_id IS NULL), 0)::NUMERIC(18,2) AS walkin_revenue
            FROM sales s
            WHERE ${sScope}
              AND s.status IN ${FINALIZED_SQL}
              AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
            GROUP BY 1
          )
          SELECT
            COALESCE(am.month_key, rm.month_key) AS month_key,
            COALESCE(rm.new_customers, 0)::INT AS new_customers,
            COALESCE(am.active_buyers, 0)::INT AS active_buyers,
            COALESCE(am.registered_revenue, 0)::NUMERIC(18,2) AS registered_revenue,
            COALESCE(am.walkin_revenue, 0)::NUMERIC(18,2) AS walkin_revenue
          FROM act_m am
          FULL OUTER JOIN reg_m rm ON am.month_key = rm.month_key
          ORDER BY month_key ASC
        `,
        (() => {
          // Rebuild clean param list specifically for monthlyAcquisitionRes using $1=tz,$2=from,$3=to + company/branch
          const mScope = buildScopeSql('s', filters, 4);
          return [filters.timezone, filters.from_date, filters.to_date, ...mScope.values];
        })()
      ),
      client.query(
        `
          SELECT
            COALESCE(SUM(ct.debit_amount - ct.credit_amount), 0)::NUMERIC(18,2) AS total_receivable
          FROM customer_transactions ct
          ${ctCompanySql}
        `,
        recParams
      ),
    ]);

  return {
    masterSummary: masterSummaryRes.rows[0] || {},
    salesMix: salesMixRes.rows[0] || {},
    groupMix: groupRes.rows,
    monthlyTrend: monthlyAcquisitionRes.rows,
    receivableSummary: receivableRes.rows[0] || {},
  };
};

export const fetchCustomerSegmentsAndTop = async (filters = {}, db = null) => {
  const client = db || getPool();
  const inactiveDays = Number(filters.inactive_days || 60);
  const { scopeSql: sScope, values: baseVals, nextIdx } = buildScopeSql('s', filters, 4);
  const extraVals = [];
  let idx = nextIdx;

  const cuConds = [];
  if (filters.company_id !== null && filters.company_id !== undefined) {
    cuConds.push(`cu.company_id = $${idx++}`);
    extraVals.push(filters.company_id);
  }
  const masterExtra = addCustMasterFilters(filters, 'cu', idx, extraVals);
  idx = masterExtra.nextIdx;

  const cuWhere = cuConds.length || masterExtra.extraSql
    ? `WHERE ${[...cuConds, masterExtra.extraSql ? masterExtra.extraSql.replace(/^AND /, '') : null].filter(Boolean).join(' AND ')}`
    : '';

  const inactiveIdx = idx++;
  extraVals.push(inactiveDays);

  const params = [filters.timezone, filters.from_date, filters.to_date, ...baseVals, ...extraVals];

  const baseCte = `
    WITH customer_sales AS (
      SELECT
        s.customer_id,
        COUNT(*)::INT AS invoice_count,
        COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) AS total_spend,
        COALESCE(SUM(s.paid_amount), 0)::NUMERIC(18,2) AS paid_amount,
        MAX((s.sale_date AT TIME ZONE $1)::DATE) AS last_purchase_date
      FROM sales s
      WHERE ${sScope}
        AND s.customer_id IS NOT NULL
        AND s.status IN ${FINALIZED_SQL}
      GROUP BY s.customer_id
    ),
    period_sales AS (
      SELECT
        s.customer_id,
        COUNT(*)::INT AS period_orders,
        COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) AS period_spend
      FROM sales s
      WHERE ${sScope}
        AND s.customer_id IS NOT NULL
        AND s.status IN ${FINALIZED_SQL}
        AND (s.sale_date AT TIME ZONE $1)::DATE BETWEEN $2::DATE AND $3::DATE
      GROUP BY s.customer_id
    ),
    cust_bal AS (
      SELECT
        ct.customer_id,
        COALESCE(SUM(ct.debit_amount - ct.credit_amount), 0)::NUMERIC(18,2) AS balance_due
      FROM customer_transactions ct
      GROUP BY ct.customer_id
    ),
    segmented AS (
      SELECT
        cu.id AS customer_id,
        cu.customer_code,
        cu.display_name,
        cu.customer_type,
        cu.phone,
        cg.group_name,
        cu.credit_limit,
        COALESCE(cs.invoice_count, 0)::INT AS lifetime_orders,
        COALESCE(cs.total_spend, 0)::NUMERIC(18,2) AS lifetime_spend,
        COALESCE(ps.period_orders, 0)::INT AS period_orders,
        COALESCE(ps.period_spend, 0)::NUMERIC(18,2) AS period_spend,
        COALESCE(cb.balance_due, 0)::NUMERIC(18,2) AS balance_due,
        cs.last_purchase_date,
        CASE
          WHEN cs.last_purchase_date IS NULL THEN NULL
          ELSE GREATEST(0, ((NOW() AT TIME ZONE $1)::DATE - cs.last_purchase_date))::INT
        END AS days_since_last_order,
        CASE
          WHEN COALESCE(cs.invoice_count, 0) = 0 THEN 'NO_PURCHASE'
          WHEN COALESCE(cs.invoice_count, 0) >= 3 AND ((NOW() AT TIME ZONE $1)::DATE - cs.last_purchase_date) <= 30 THEN 'CHAMPIONS'
          WHEN COALESCE(cs.invoice_count, 0) >= 2 AND ((NOW() AT TIME ZONE $1)::DATE - cs.last_purchase_date) <= $${inactiveIdx}::INT THEN 'LOYAL'
          WHEN ((NOW() AT TIME ZONE $1)::DATE - cs.last_purchase_date) > $${inactiveIdx}::INT THEN 'AT_RISK'
          ELSE 'REGULAR'
        END AS segment
      FROM customers cu
      LEFT JOIN customer_groups cg ON cg.company_id = cu.company_id AND cg.id = cu.customer_group_id
      LEFT JOIN customer_sales cs ON cs.customer_id = cu.id
      LEFT JOIN period_sales ps ON ps.customer_id = cu.id
      LEFT JOIN cust_bal cb ON cb.customer_id = cu.id
      ${cuWhere}
    )
  `;

  const [segmentRes, topRes, riskRes] = await Promise.all([
    client.query(
      `
        ${baseCte}
        SELECT
          segment,
          COUNT(*)::INT AS customer_count,
          COALESCE(SUM(lifetime_orders), 0)::INT AS lifetime_orders,
          COALESCE(SUM(lifetime_spend), 0)::NUMERIC(18,2) AS lifetime_spend,
          COALESCE(SUM(period_spend), 0)::NUMERIC(18,2) AS period_spend,
          COALESCE(SUM(balance_due), 0)::NUMERIC(18,2) AS balance_due
        FROM segmented
        GROUP BY segment
        ORDER BY lifetime_spend DESC
      `,
      params
    ),
    client.query(
      `
        ${baseCte}
        SELECT * FROM segmented
        ORDER BY period_spend DESC, lifetime_spend DESC, customer_id ASC
        LIMIT $${idx} OFFSET $${idx + 1}
      `,
      [...params, filters.limit, filters.offset]
    ),
    client.query(
      `
        ${baseCte}
        SELECT * FROM segmented
        WHERE balance_due > 0 OR segment = 'AT_RISK'
        ORDER BY balance_due DESC, lifetime_spend DESC
        LIMIT $${idx} OFFSET $${idx + 1}
      `,
      [...params, filters.limit, filters.offset]
    ),
  ]);

  return {
    segments: segmentRes.rows,
    topCustomers: topRes.rows,
    riskWatchlist: riskRes.rows,
  };
};
