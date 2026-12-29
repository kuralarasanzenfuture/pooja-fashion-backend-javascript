import { getDatabasePool } from '../../../database/connection.js';
import { FINALIZED_SALE_STATUSES } from '../shared/reports.types.js';
import { buildScopeSql } from '../shared/reports.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const FINALIZED_SQL = `(${FINALIZED_SALE_STATUSES.map((s) => `'${s}'`).join(', ')})`;

export const fetchCustomerSalesReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: saleScope, values: baseVals, nextIdx } = buildScopeSql('s', filters, 4);
  const retScope = buildScopeSql('sr', filters, 4).scopeSql;

  const extraConds = [];
  const extraVals = [];
  let idx = nextIdx;
  if (filters.customer_id) {
    extraConds.push(`cu.id = $${idx++}`);
    extraVals.push(filters.customer_id);
  }
  if (filters.search) {
    extraConds.push(`(cu.display_name ILIKE $${idx} OR cu.customer_code ILIKE $${idx} OR COALESCE(cu.phone, '') ILIKE $${idx})`);
    extraVals.push(`%${filters.search}%`);
    idx++;
  }
  const extraSql = extraConds.length ? `AND ${extraConds.join(' AND ')}` : '';
  const params = [filters.timezone, filters.from_date, filters.to_date, ...baseVals, ...extraVals];

  const baseCte = `
    WITH s_agg AS (
      SELECT
        s.customer_id,
        COUNT(*)::INT AS invoice_count,
        COALESCE(SUM(s.total_quantity), 0)::NUMERIC(18,3) AS total_quantity,
        COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) AS gross_sales,
        COALESCE(SUM(s.paid_amount), 0)::NUMERIC(18,2) AS paid_amount,
        COALESCE(SUM(s.due_amount), 0)::NUMERIC(18,2) AS due_amount,
        MAX((s.sale_date AT TIME ZONE $1)::DATE) AS last_sale_date
      FROM sales s
      WHERE ${saleScope}
        AND s.customer_id IS NOT NULL
        AND s.status IN ${FINALIZED_SQL}
        AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
        AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)
      GROUP BY s.customer_id
    ),
    r_agg AS (
      SELECT
        sr.customer_id,
        COUNT(*)::INT AS return_count,
        COALESCE(SUM(sr.grand_total), 0)::NUMERIC(18,2) AS returns_amount
      FROM sales_returns sr
      WHERE ${retScope}
        AND sr.customer_id IS NOT NULL
        AND sr.status = 'posted'
        AND ($2::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE >= $2::DATE)
        AND ($3::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE <= $3::DATE)
      GROUP BY sr.customer_id
    ),
    combined AS (
      SELECT
        cu.id AS customer_id,
        cu.customer_code,
        cu.display_name,
        cu.customer_type,
        cu.phone,
        cg.group_name,
        sa.invoice_count,
        sa.total_quantity,
        sa.gross_sales,
        COALESCE(ra.return_count, 0)::INT AS return_count,
        COALESCE(ra.returns_amount, 0)::NUMERIC(18,2) AS returns_amount,
        (sa.gross_sales - COALESCE(ra.returns_amount, 0))::NUMERIC(18,2) AS net_sales,
        sa.paid_amount,
        sa.due_amount,
        sa.last_sale_date
      FROM s_agg sa
      JOIN customers cu ON cu.id = sa.customer_id
      LEFT JOIN customer_groups cg ON cg.company_id = cu.company_id AND cg.id = cu.customer_group_id
      LEFT JOIN r_agg ra ON ra.customer_id = cu.id
      WHERE 1=1 ${extraSql}
    )
  `;

  const [summaryRes, rowsRes] = await Promise.all([
    client.query(
      `${baseCte}
       SELECT COUNT(*)::INT AS total_customers,
              COALESCE(SUM(invoice_count), 0)::INT AS total_invoices,
              COALESCE(SUM(gross_sales), 0)::NUMERIC(18,2) AS total_gross_sales,
              COALESCE(SUM(returns_amount), 0)::NUMERIC(18,2) AS total_returns_amount,
              COALESCE(SUM(net_sales), 0)::NUMERIC(18,2) AS total_net_sales,
              COALESCE(SUM(due_amount), 0)::NUMERIC(18,2) AS total_due_amount
       FROM combined`,
      params
    ),
    client.query(
      `${baseCte}
       SELECT * FROM combined
       ORDER BY net_sales DESC, invoice_count DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...params, filters.limit, filters.offset]
    ),
  ]);

  const summary = summaryRes.rows[0] || {};
  return { rows: rowsRes.rows, total: Number(summary.total_customers || 0), summary };
};

export const fetchCustomerDueReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const conds = [];
  const vals = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conds.push(`cu.company_id = $${idx++}`);
    vals.push(filters.company_id);
  }
  if (filters.customer_group_id) {
    conds.push(`cu.customer_group_id = $${idx++}`);
    vals.push(filters.customer_group_id);
  }
  if (filters.search) {
    conds.push(`(cu.display_name ILIKE $${idx} OR cu.customer_code ILIKE $${idx} OR COALESCE(cu.phone, '') ILIKE $${idx})`);
    vals.push(`%${filters.search}%`);
    idx++;
  }

  const branchCtCond = filters.branch_id
    ? `AND (ct.branch_id IS NULL OR ct.branch_id = $${idx++})`
    : '';
  if (filters.branch_id) vals.push(filters.branch_id);

  const havingSql = filters.include_zero
    ? ''
    : `HAVING (COALESCE(SUM(ct.debit_amount - ct.credit_amount), 0)) > 0`;

  const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const baseCte = `
    WITH balances AS (
      SELECT
        cu.id AS customer_id,
        cu.customer_code,
        cu.display_name,
        cu.customer_type,
        cu.phone,
        cu.credit_limit,
        cu.credit_days,
        cu.status,
        cg.group_name,
        COALESCE(SUM(ct.debit_amount), 0)::NUMERIC(18,2) AS total_debits,
        COALESCE(SUM(ct.credit_amount), 0)::NUMERIC(18,2) AS total_credits,
        COALESCE(SUM(ct.debit_amount - ct.credit_amount), 0)::NUMERIC(18,2) AS balance_due,
        MAX(ct.transaction_date) AS last_transaction_date
      FROM customers cu
      LEFT JOIN customer_groups cg ON cg.company_id = cu.company_id AND cg.id = cu.customer_group_id
      LEFT JOIN customer_transactions ct
        ON ct.company_id = cu.company_id
       AND ct.customer_id = cu.id
       ${branchCtCond}
      ${whereSql}
      GROUP BY cu.id, cu.customer_code, cu.display_name, cu.customer_type, cu.phone, cu.credit_limit, cu.credit_days, cu.status, cg.group_name
      ${havingSql}
    )
  `;

  const [summaryRes, rowsRes] = await Promise.all([
    client.query(
      `${baseCte}
       SELECT
         COUNT(*)::INT AS total_customers,
         COALESCE(SUM(total_debits), 0)::NUMERIC(18,2) AS total_debits,
         COALESCE(SUM(total_credits), 0)::NUMERIC(18,2) AS total_credits,
         COALESCE(SUM(balance_due), 0)::NUMERIC(18,2) AS total_receivable
       FROM balances`,
      vals
    ),
    client.query(
      `${baseCte}
       SELECT * FROM balances
       ORDER BY balance_due DESC, display_name ASC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...vals, filters.limit, filters.offset]
    ),
  ]);

  const summary = summaryRes.rows[0] || {};
  return { rows: rowsRes.rows, total: Number(summary.total_customers || 0), summary };
};

export const fetchCustomerStatementsReport = async (filters = {}, db = null) => {
  const client = db || getPool();

  if (filters.customer_id) {
    const custConds = [`id = $1`];
    const custVals = [filters.customer_id];
    if (filters.company_id !== undefined && filters.company_id !== null) {
      custConds.push(`company_id = $2`);
      custVals.push(filters.company_id);
    }

    const custRes = await client.query(
      `SELECT id, company_id, customer_code, display_name, phone, email, credit_limit, credit_days
       FROM customers WHERE ${custConds.join(' AND ')} LIMIT 1`,
      custVals
    );
    const customer = custRes.rows[0] || null;
    if (!customer) return { customer: null, opening_balance: 0, entries: [], total: 0 };

    const openRes = await client.query(
      `SELECT COALESCE(SUM(debit_amount - credit_amount), 0)::NUMERIC(18,2) AS opening_balance
       FROM customer_transactions
       WHERE company_id = $1
         AND customer_id = $2
         AND ($3::DATE IS NOT NULL AND (transaction_date AT TIME ZONE $4)::DATE < $3::DATE)`,
      [customer.company_id, customer.id, filters.from_date, filters.timezone]
    );
    const openingBalance = Number(openRes.rows[0]?.opening_balance || 0);

    const needsTimezone = Boolean(filters.from_date || filters.to_date);
    const txConds = [`company_id = $1`, `customer_id = $2`];
    const txVals = needsTimezone
      ? [customer.company_id, customer.id, filters.timezone]
      : [customer.company_id, customer.id];
    let idx = needsTimezone ? 4 : 3;

    if (filters.branch_id) {
      txConds.push(`(branch_id IS NULL OR branch_id = $${idx++})`);
      txVals.push(filters.branch_id);
    }
    if (filters.transaction_type) {
      txConds.push(`transaction_type = $${idx++}`);
      txVals.push(filters.transaction_type);
    }
    if (filters.from_date) {
      txConds.push(`(transaction_date AT TIME ZONE $3)::DATE >= $${idx++}::DATE`);
      txVals.push(filters.from_date);
    }
    if (filters.to_date) {
      txConds.push(`(transaction_date AT TIME ZONE $3)::DATE <= $${idx++}::DATE`);
      txVals.push(filters.to_date);
    }

    const entriesRes = await client.query(
      `
        SELECT
          id,
          transaction_no,
          transaction_date,
          transaction_type,
          reference_type,
          reference_id,
          reference_no,
          debit_amount,
          credit_amount,
          description,
          ($${idx}::NUMERIC(18,2) + SUM(debit_amount - credit_amount) OVER (ORDER BY transaction_date ASC, id ASC))::NUMERIC(18,2) AS running_balance
        FROM customer_transactions
        WHERE ${txConds.join(' AND ')}
        ORDER BY transaction_date ASC, id ASC
      `,
      [...txVals, openingBalance]
    );

    return {
      customer,
      opening_balance: openingBalance,
      entries: entriesRes.rows,
      total: entriesRes.rows.length,
    };
  }

  // Fallback directory-level customer statement summary when no single customer_id is passed
  const needsTimezone = Boolean(filters.from_date || filters.to_date);
  const conds = [];
  const vals = needsTimezone ? [filters.timezone] : [];
  let idx = needsTimezone ? 2 : 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conds.push(`ct.company_id = $${idx++}`);
    vals.push(filters.company_id);
  }
  if (filters.branch_id) {
    conds.push(`(ct.branch_id IS NULL OR ct.branch_id = $${idx++})`);
    vals.push(filters.branch_id);
  }
  if (filters.from_date) {
    conds.push(`(ct.transaction_date AT TIME ZONE $1)::DATE >= $${idx++}::DATE`);
    vals.push(filters.from_date);
  }
  if (filters.to_date) {
    conds.push(`(ct.transaction_date AT TIME ZONE $1)::DATE <= $${idx++}::DATE`);
    vals.push(filters.to_date);
  }
  if (filters.search) {
    conds.push(`(cu.display_name ILIKE $${idx} OR cu.customer_code ILIKE $${idx} OR ct.transaction_no ILIKE $${idx})`);
    vals.push(`%${filters.search}%`);
    idx++;
  }

  const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const [countRes, rowsRes] = await Promise.all([
    client.query(
      `SELECT COUNT(*)::INT AS total,
              COALESCE(SUM(ct.debit_amount), 0)::NUMERIC(18,2) AS total_debits,
              COALESCE(SUM(ct.credit_amount), 0)::NUMERIC(18,2) AS total_credits
       FROM customer_transactions ct
       JOIN customers cu ON cu.company_id = ct.company_id AND cu.id = ct.customer_id
       ${whereSql}`,
      vals
    ),
    client.query(
      `SELECT ct.*, cu.customer_code, cu.display_name, cu.phone
       FROM customer_transactions ct
       JOIN customers cu ON cu.company_id = ct.company_id AND cu.id = ct.customer_id
       ${whereSql}
       ORDER BY ct.transaction_date DESC, ct.id DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...vals, filters.limit, filters.offset]
    ),
  ]);

  const s = countRes.rows[0] || {};
  return {
    customer: null,
    summary: s,
    entries: rowsRes.rows,
    total: Number(s.total || 0),
  };
};
