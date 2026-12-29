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

export const fetchIncomeReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: sScope, values: baseVals } = buildScopeSql('s', filters, 4);
  const srScope = buildScopeSql('sr', filters, 4).scopeSql;
  const crScope = buildScopeSql('cr', filters, 4).scopeSql;
  const spScope = buildScopeSql('sp', filters, 4).scopeSql;
  const params = [filters.timezone, filters.from_date, filters.to_date, ...baseVals];

  const [kpiRes, dailyRes] = await Promise.all([
    client.query(
      `
        SELECT
          (SELECT COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) FROM sales s
            WHERE ${sScope} AND s.status IN ${SALE_STATUS_SQL}
              AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS gross_sales_billed,
          (SELECT COALESCE(SUM(s.taxable_amount), 0)::NUMERIC(18,2) FROM sales s
            WHERE ${sScope} AND s.status IN ${SALE_STATUS_SQL}
              AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS taxable_sales_revenue,
          (SELECT COALESCE(SUM(sr.grand_total), 0)::NUMERIC(18,2) FROM sales_returns sr
            WHERE ${srScope} AND sr.status = 'posted'
              AND ($2::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS sales_returns_amount,
          (SELECT COALESCE(SUM(sp.amount), 0)::NUMERIC(18,2)
            FROM sales_payments sp
            JOIN payment_methods pm ON pm.company_id = sp.company_id AND pm.id = sp.payment_method_id
            WHERE ${spScope} AND sp.status = 'posted' AND pm.method_type <> 'customer_credit'
              AND ($2::DATE IS NULL OR (sp.payment_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (sp.payment_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS pos_payment_collections,
          (SELECT COALESCE(SUM(cr.amount), 0)::NUMERIC(18,2) FROM customer_receipts cr
            WHERE ${crScope} AND cr.status = 'posted'
              AND ($2::DATE IS NULL OR (cr.receipt_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (cr.receipt_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS customer_receipt_collections
      `,
      params
    ),
    client.query(
      `
        WITH daily_sales AS (
          SELECT
            (s.sale_date AT TIME ZONE $1)::DATE AS report_date,
            COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) AS sales_billed,
            COALESCE(SUM(s.paid_amount), 0)::NUMERIC(18,2) AS immediate_collections
          FROM sales s
          WHERE ${sScope} AND s.status IN ${SALE_STATUS_SQL}
            AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
            AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)
          GROUP BY 1
        ),
        daily_receipts AS (
          SELECT
            (cr.receipt_date AT TIME ZONE $1)::DATE AS report_date,
            COALESCE(SUM(cr.amount), 0)::NUMERIC(18,2) AS credit_collections
          FROM customer_receipts cr
          WHERE ${crScope} AND cr.status = 'posted'
            AND ($2::DATE IS NULL OR (cr.receipt_date AT TIME ZONE $1)::DATE >= $2::DATE)
            AND ($3::DATE IS NULL OR (cr.receipt_date AT TIME ZONE $1)::DATE <= $3::DATE)
          GROUP BY 1
        ),
        daily_returns AS (
          SELECT
            (sr.return_date AT TIME ZONE $1)::DATE AS report_date,
            COALESCE(SUM(sr.grand_total), 0)::NUMERIC(18,2) AS returns_amount
          FROM sales_returns sr
          WHERE ${srScope} AND sr.status = 'posted'
            AND ($2::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE >= $2::DATE)
            AND ($3::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE <= $3::DATE)
          GROUP BY 1
        ),
        all_days AS (
          SELECT report_date FROM daily_sales
          UNION
          SELECT report_date FROM daily_receipts
          UNION
          SELECT report_date FROM daily_returns
        )
        SELECT
          d.report_date,
          COALESCE(ds.sales_billed, 0)::NUMERIC(18,2) AS sales_billed,
          COALESCE(ds.immediate_collections, 0)::NUMERIC(18,2) AS immediate_collections,
          COALESCE(dr.credit_collections, 0)::NUMERIC(18,2) AS credit_collections,
          COALESCE(ret.returns_amount, 0)::NUMERIC(18,2) AS returns_amount,
          (COALESCE(ds.immediate_collections, 0) + COALESCE(dr.credit_collections, 0))::NUMERIC(18,2) AS total_cash_bank_inflow
        FROM all_days d
        LEFT JOIN daily_sales ds ON ds.report_date = d.report_date
        LEFT JOIN daily_receipts dr ON dr.report_date = d.report_date
        LEFT JOIN daily_returns ret ON ret.report_date = d.report_date
        ORDER BY d.report_date DESC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}
      `,
      [...params, filters.limit, filters.offset]
    ),
  ]);

  return { summary: kpiRes.rows[0] || {}, rows: dailyRes.rows };
};

export const fetchExpenseReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: piScope, values: baseVals } = buildScopeSql('pi', filters, 3);
  const prScope = buildScopeSql('pr', filters, 3).scopeSql;
  const ppScope = buildScopeSql('pp', filters, 3).scopeSql;
  const companyFilter =
    filters.company_id !== undefined && filters.company_id !== null
      ? `e.company_id = $3`
      : '1=1';

  const params = [filters.from_date, filters.to_date, ...baseVals];
  const compOnlyParam =
    filters.company_id !== undefined && filters.company_id !== null ? [filters.company_id] : [];

  const [kpiRes, payrollRes, outflowsRes] = await Promise.all([
    client.query(
      `
        SELECT
          (SELECT COALESCE(SUM(pi.grand_total), 0)::NUMERIC(18,2) FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND ($1::DATE IS NULL OR pi.invoice_date >= $1::DATE)
              AND ($2::DATE IS NULL OR pi.invoice_date <= $2::DATE)) AS total_purchases_billed,
          (SELECT COALESCE(SUM(pi.freight_amount + pi.other_charges), 0)::NUMERIC(18,2) FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND ($1::DATE IS NULL OR pi.invoice_date >= $1::DATE)
              AND ($2::DATE IS NULL OR pi.invoice_date <= $2::DATE)) AS purchase_freight_and_charges,
          (SELECT COALESCE(SUM(pr.grand_total), 0)::NUMERIC(18,2) FROM purchase_returns pr
            WHERE ${prScope} AND pr.status = 'posted'
              AND ($1::DATE IS NULL OR pr.return_date >= $1::DATE)
              AND ($2::DATE IS NULL OR pr.return_date <= $2::DATE)) AS purchase_returns_credit,
          (SELECT COALESCE(SUM(pp.amount), 0)::NUMERIC(18,2) FROM purchase_payments pp
            WHERE ${ppScope} AND pp.status = 'posted'
              AND ($1::DATE IS NULL OR pp.payment_date >= $1::DATE)
              AND ($2::DATE IS NULL OR pp.payment_date <= $2::DATE)) AS supplier_payments_disbursed
      `,
      params
    ),
    client.query(
      `
        SELECT
          COUNT(DISTINCT e.id)::INT AS active_salaried_employees,
          COALESCE(SUM(esh.net_salary), 0)::NUMERIC(18,2) AS active_monthly_payroll_net,
          COALESCE(SUM(esh.gross_salary), 0)::NUMERIC(18,2) AS active_monthly_payroll_gross
        FROM employees e
        JOIN LATERAL (
          SELECT s.gross_salary, s.net_salary, s.salary_type
          FROM employee_salary_history s
          WHERE s.company_id = e.company_id
            AND s.employee_id = e.id
            AND (s.effective_to IS NULL OR s.effective_to >= CURRENT_DATE)
          ORDER BY s.effective_from DESC, s.id DESC
          LIMIT 1
        ) esh ON TRUE
        WHERE e.employment_status = 'active'
          AND ${filters.company_id !== undefined && filters.company_id !== null ? 'e.company_id = $1' : '1=1'}
      `,
      compOnlyParam
    ),
    client.query(
      `
        WITH ledger AS (
          SELECT
            pp.payment_date::DATE AS expense_date,
            'SUPPLIER_PAYMENT' AS category,
            pp.payment_number AS reference_no,
            pp.payment_method,
            sup.supplier_name AS party_name,
            pp.amount AS amount,
            COALESCE(pp.notes, 'Supplier payment disbursement') AS description
          FROM purchase_payments pp
          JOIN suppliers sup ON sup.company_id = pp.company_id AND sup.id = pp.supplier_id
          WHERE ${ppScope} AND pp.status = 'posted'
            AND ($1::DATE IS NULL OR pp.payment_date >= $1::DATE)
            AND ($2::DATE IS NULL OR pp.payment_date <= $2::DATE)
          UNION ALL
          SELECT
            srr.refund_date::DATE AS expense_date,
            'SALES_REFUND' AS category,
            srr.refund_number AS reference_no,
            pm.method_type AS payment_method,
            COALESCE(s.customer_name_snapshot, 'Walk-in Customer') AS party_name,
            srr.refund_amount AS amount,
            COALESCE(srr.notes, 'Sales return refund paid to customer') AS description
          FROM sales_return_refunds srr
          JOIN payment_methods pm ON pm.company_id = srr.company_id AND pm.id = srr.payment_method_id
          JOIN sales_returns sr ON sr.company_id = srr.company_id AND sr.id = srr.sales_return_id
          LEFT JOIN sales s ON s.company_id = sr.company_id AND s.id = sr.original_sale_id
          WHERE ${buildScopeSql('srr', filters, 3).scopeSql} AND srr.status = 'posted'
            AND ($1::DATE IS NULL OR srr.refund_date::DATE >= $1::DATE)
            AND ($2::DATE IS NULL OR srr.refund_date::DATE <= $2::DATE)
        )
        SELECT * FROM ledger
        ORDER BY expense_date DESC, reference_no DESC
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}
      `,
      [...params, filters.limit, filters.offset]
    ),
  ]);

  void companyFilter;
  return {
    summary: kpiRes.rows[0] || {},
    payroll: payrollRes.rows[0] || {},
    rows: outflowsRes.rows,
  };
};

export const fetchCashReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: spScope, values: baseVals, nextIdx } = buildScopeSql('sp', filters, 4);
  const crScope = buildScopeSql('cr', filters, 4).scopeSql;
  const srrScope = buildScopeSql('srr', filters, 4).scopeSql;
  const ppScope = buildScopeSql('pp', filters, 4).scopeSql;
  const prsScope = buildScopeSql('prs', filters, 4).scopeSql;

  let idx = nextIdx;
  const extraVals = [];
  let prsRegisterFilter = '';
  if (filters.pos_register_id) {
    prsRegisterFilter = `AND prs.pos_register_id = $${idx++}`;
    extraVals.push(filters.pos_register_id);
  }
  const params = [filters.timezone, filters.from_date, filters.to_date, ...baseVals, ...extraVals];

  const [kpiRes, sessionsRes, ledgerRes] = await Promise.all([
    client.query(
      `
        SELECT
          (SELECT COALESCE(SUM(sp.amount), 0)::NUMERIC(18,2)
            FROM sales_payments sp
            JOIN payment_methods pm ON pm.company_id = sp.company_id AND pm.id = sp.payment_method_id
            WHERE ${spScope} AND sp.status = 'posted' AND pm.method_type = 'cash'
              AND ($2::DATE IS NULL OR (sp.payment_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (sp.payment_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS cash_sales_inflow,
          (SELECT COALESCE(SUM(cr.amount), 0)::NUMERIC(18,2)
            FROM customer_receipts cr
            WHERE ${crScope} AND cr.status = 'posted' AND cr.payment_method = 'cash'
              AND ($2::DATE IS NULL OR (cr.receipt_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (cr.receipt_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS cash_receipts_inflow,
          (SELECT COALESCE(SUM(srr.refund_amount), 0)::NUMERIC(18,2)
            FROM sales_return_refunds srr
            JOIN payment_methods pm ON pm.company_id = srr.company_id AND pm.id = srr.payment_method_id
            WHERE ${srrScope} AND srr.status = 'posted' AND pm.method_type = 'cash'
              AND ($2::DATE IS NULL OR (srr.refund_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (srr.refund_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS cash_refunds_outflow,
          (SELECT COALESCE(SUM(pp.amount), 0)::NUMERIC(18,2)
            FROM purchase_payments pp
            WHERE ${ppScope} AND pp.status = 'posted' AND pp.payment_method = 'cash'
              AND ($2::DATE IS NULL OR pp.payment_date >= $2::DATE)
              AND ($3::DATE IS NULL OR pp.payment_date <= $3::DATE)) AS cash_supplier_outflow
      `,
      params.slice(0, nextIdx - 1)
    ),
    client.query(
      `
        SELECT
          prs.id,
          prs.session_number,
          reg.register_code,
          reg.register_name,
          b.branch_name,
          u.username AS cashier_username,
          prs.opened_at,
          prs.closed_at,
          prs.opening_cash,
          prs.expected_cash,
          prs.actual_cash,
          prs.cash_difference,
          prs.status
        FROM pos_register_sessions prs
        JOIN pos_registers reg ON reg.company_id = prs.company_id AND reg.id = prs.pos_register_id
        JOIN branches b ON b.company_id = prs.company_id AND b.id = prs.branch_id
        LEFT JOIN users u ON u.id = prs.cashier_user_id
        WHERE ${prsScope}
          ${prsRegisterFilter}
          AND ($2::DATE IS NULL OR (prs.opened_at AT TIME ZONE $1)::DATE >= $2::DATE)
          AND ($3::DATE IS NULL OR (prs.opened_at AT TIME ZONE $1)::DATE <= $3::DATE)
        ORDER BY prs.opened_at DESC, prs.id DESC
        LIMIT 25
      `,
      params
    ),
    client.query(
      `
        WITH cash_txns AS (
          SELECT
            sp.payment_date AS txn_date,
            'INFLOW' AS direction,
            'POS_SALE' AS source_type,
            sp.payment_number AS reference_no,
            sp.amount AS amount,
            COALESCE(sp.notes, 'Cash sale payment') AS notes
          FROM sales_payments sp
          JOIN payment_methods pm ON pm.company_id = sp.company_id AND pm.id = sp.payment_method_id
          WHERE ${spScope} AND sp.status = 'posted' AND pm.method_type = 'cash'
            AND ($2::DATE IS NULL OR (sp.payment_date AT TIME ZONE $1)::DATE >= $2::DATE)
            AND ($3::DATE IS NULL OR (sp.payment_date AT TIME ZONE $1)::DATE <= $3::DATE)
          UNION ALL
          SELECT
            cr.receipt_date AS txn_date,
            'INFLOW' AS direction,
            'CUSTOMER_RECEIPT' AS source_type,
            cr.receipt_no AS reference_no,
            cr.amount AS amount,
            COALESCE(cr.notes, 'Customer cash receipt') AS notes
          FROM customer_receipts cr
          WHERE ${crScope} AND cr.status = 'posted' AND cr.payment_method = 'cash'
            AND ($2::DATE IS NULL OR (cr.receipt_date AT TIME ZONE $1)::DATE >= $2::DATE)
            AND ($3::DATE IS NULL OR (cr.receipt_date AT TIME ZONE $1)::DATE <= $3::DATE)
          UNION ALL
          SELECT
            srr.refund_date AS txn_date,
            'OUTFLOW' AS direction,
            'SALES_REFUND' AS source_type,
            srr.refund_number AS reference_no,
            srr.refund_amount AS amount,
            COALESCE(srr.notes, 'Cash return refund') AS notes
          FROM sales_return_refunds srr
          JOIN payment_methods pm ON pm.company_id = srr.company_id AND pm.id = srr.payment_method_id
          WHERE ${srrScope} AND srr.status = 'posted' AND pm.method_type = 'cash'
            AND ($2::DATE IS NULL OR (srr.refund_date AT TIME ZONE $1)::DATE >= $2::DATE)
            AND ($3::DATE IS NULL OR (srr.refund_date AT TIME ZONE $1)::DATE <= $3::DATE)
          UNION ALL
          SELECT
            pp.payment_date::TIMESTAMPTZ AS txn_date,
            'OUTFLOW' AS direction,
            'SUPPLIER_PAYMENT' AS source_type,
            pp.payment_number AS reference_no,
            pp.amount AS amount,
            COALESCE(pp.notes, 'Cash payment to supplier') AS notes
          FROM purchase_payments pp
          WHERE ${ppScope} AND pp.status = 'posted' AND pp.payment_method = 'cash'
            AND ($2::DATE IS NULL OR pp.payment_date >= $2::DATE)
            AND ($3::DATE IS NULL OR pp.payment_date <= $3::DATE)
        )
        SELECT * FROM cash_txns
        ORDER BY txn_date DESC, reference_no DESC
        LIMIT $${idx} OFFSET $${idx + 1}
      `,
      [...params, filters.limit, filters.offset]
    ),
  ]);

  return {
    summary: kpiRes.rows[0] || {},
    sessions: sessionsRes.rows,
    rows: ledgerRes.rows,
  };
};

export const fetchBankReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: spScope, values: baseVals, nextIdx } = buildScopeSql('sp', filters, 4);
  const crScope = buildScopeSql('cr', filters, 4).scopeSql;
  const srrScope = buildScopeSql('srr', filters, 4).scopeSql;
  const ppScope = buildScopeSql('pp', filters, 4).scopeSql;

  let idx = nextIdx;
  const extraVals = [];
  let ppBankCond = '';
  if (filters.bank_account_id) {
    ppBankCond = `AND pp.bank_account_id = $${idx++}`;
    extraVals.push(filters.bank_account_id);
  }
  const cbWhere =
    filters.company_id !== undefined && filters.company_id !== null
      ? `WHERE cb.company_id = $1 AND cb.is_active = TRUE`
      : `WHERE cb.is_active = TRUE`;
  const cbParams =
    filters.company_id !== undefined && filters.company_id !== null ? [filters.company_id] : [];

  const params = [filters.timezone, filters.from_date, filters.to_date, ...baseVals, ...extraVals];

  const BANK_TYPES_SQL = `('upi', 'card', 'bank_transfer', 'cheque', 'neft', 'rtgs', 'imps')`;

  const [accountsRes, kpiRes, ledgerRes] = await Promise.all([
    client.query(
      `
        SELECT
          cb.id,
          cb.company_id,
          cb.account_name,
          cb.account_number,
          cb.account_type,
          cb.branch_name,
          cb.ifsc_code,
          cb.opening_balance,
          cb.current_balance,
          cb.is_primary,
          b.bank_name,
          b.bank_code
        FROM company_banks cb
        JOIN banks b ON b.id = cb.bank_id
        ${cbWhere}
        ORDER BY cb.is_primary DESC, cb.id ASC
      `,
      cbParams
    ),
    client.query(
      `
        SELECT
          (SELECT COALESCE(SUM(sp.amount), 0)::NUMERIC(18,2)
            FROM sales_payments sp
            JOIN payment_methods pm ON pm.company_id = sp.company_id AND pm.id = sp.payment_method_id
            WHERE ${spScope} AND sp.status = 'posted' AND pm.method_type IN ('upi', 'card', 'bank_transfer', 'cheque')
              AND ($2::DATE IS NULL OR (sp.payment_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (sp.payment_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS bank_sales_inflow,
          (SELECT COALESCE(SUM(cr.amount), 0)::NUMERIC(18,2)
            FROM customer_receipts cr
            WHERE ${crScope} AND cr.status = 'posted' AND cr.payment_method IN ${BANK_TYPES_SQL}
              AND ($2::DATE IS NULL OR (cr.receipt_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (cr.receipt_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS bank_receipts_inflow,
          (SELECT COALESCE(SUM(srr.refund_amount), 0)::NUMERIC(18,2)
            FROM sales_return_refunds srr
            JOIN payment_methods pm ON pm.company_id = srr.company_id AND pm.id = srr.payment_method_id
            WHERE ${srrScope} AND srr.status = 'posted' AND pm.method_type IN ('upi', 'card', 'bank_transfer', 'cheque')
              AND ($2::DATE IS NULL OR (srr.refund_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (srr.refund_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS bank_refunds_outflow,
          (SELECT COALESCE(SUM(pp.amount), 0)::NUMERIC(18,2)
            FROM purchase_payments pp
            WHERE ${ppScope} AND pp.status = 'posted' AND pp.payment_method IN ('upi', 'card', 'bank_transfer', 'cheque')
              ${ppBankCond}
              AND ($2::DATE IS NULL OR pp.payment_date >= $2::DATE)
              AND ($3::DATE IS NULL OR pp.payment_date <= $3::DATE)) AS bank_supplier_outflow
      `,
      params
    ),
    client.query(
      `
        WITH bank_txns AS (
          SELECT
            sp.payment_date AS txn_date,
            'INFLOW' AS direction,
            'POS_SALE' AS source_type,
            pm.method_type AS payment_method,
            sp.payment_number AS reference_no,
            sp.reference_number AS bank_reference,
            sp.amount AS amount,
            NULL::TEXT AS bank_account_name
          FROM sales_payments sp
          JOIN payment_methods pm ON pm.company_id = sp.company_id AND pm.id = sp.payment_method_id
          WHERE ${spScope} AND sp.status = 'posted' AND pm.method_type IN ('upi', 'card', 'bank_transfer', 'cheque')
            AND ($2::DATE IS NULL OR (sp.payment_date AT TIME ZONE $1)::DATE >= $2::DATE)
            AND ($3::DATE IS NULL OR (sp.payment_date AT TIME ZONE $1)::DATE <= $3::DATE)
          UNION ALL
          SELECT
            cr.receipt_date AS txn_date,
            'INFLOW' AS direction,
            'CUSTOMER_RECEIPT' AS source_type,
            cr.payment_method,
            cr.receipt_no AS reference_no,
            cr.reference_no AS bank_reference,
            cr.amount AS amount,
            cr.bank_name AS bank_account_name
          FROM customer_receipts cr
          WHERE ${crScope} AND cr.status = 'posted' AND cr.payment_method IN ${BANK_TYPES_SQL}
            AND ($2::DATE IS NULL OR (cr.receipt_date AT TIME ZONE $1)::DATE >= $2::DATE)
            AND ($3::DATE IS NULL OR (cr.receipt_date AT TIME ZONE $1)::DATE <= $3::DATE)
          UNION ALL
          SELECT
            pp.payment_date::TIMESTAMPTZ AS txn_date,
            'OUTFLOW' AS direction,
            'SUPPLIER_PAYMENT' AS source_type,
            pp.payment_method,
            pp.payment_number AS reference_no,
            pp.reference_number AS bank_reference,
            pp.amount AS amount,
            cb.account_name AS bank_account_name
          FROM purchase_payments pp
          LEFT JOIN company_banks cb ON cb.id = pp.bank_account_id
          WHERE ${ppScope} AND pp.status = 'posted' AND pp.payment_method IN ('upi', 'card', 'bank_transfer', 'cheque')
            ${ppBankCond}
            AND ($2::DATE IS NULL OR pp.payment_date >= $2::DATE)
            AND ($3::DATE IS NULL OR pp.payment_date <= $3::DATE)
        )
        SELECT * FROM bank_txns
        ORDER BY txn_date DESC, reference_no DESC
        LIMIT $${idx} OFFSET $${idx + 1}
      `,
      [...params, filters.limit, filters.offset]
    ),
  ]);

  return {
    accounts: accountsRes.rows,
    summary: kpiRes.rows[0] || {},
    rows: ledgerRes.rows,
  };
};

export const fetchProfitAndLossReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: sScope, values: baseVals } = buildScopeSql('s', filters, 4);
  const srScope = buildScopeSql('sr', filters, 4).scopeSql;
  const piScope = buildScopeSql('pi', filters, 4).scopeSql;
  const prScope = buildScopeSql('pr', filters, 4).scopeSql;
  const params = [filters.timezone, filters.from_date, filters.to_date, ...baseVals];

  const [kpiRes, trendRes] = await Promise.all([
    client.query(
      `
        SELECT
          (SELECT COALESCE(SUM(s.grand_total), 0)::NUMERIC(18,2) FROM sales s
            WHERE ${sScope} AND s.status IN ${SALE_STATUS_SQL}
              AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS gross_sales,
          (SELECT COALESCE(SUM(s.item_discount_amount + s.bill_discount_amount), 0)::NUMERIC(18,2) FROM sales s
            WHERE ${sScope} AND s.status IN ${SALE_STATUS_SQL}
              AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS sales_discounts,
          (SELECT COALESCE(SUM(s.taxable_amount), 0)::NUMERIC(18,2) FROM sales s
            WHERE ${sScope} AND s.status IN ${SALE_STATUS_SQL}
              AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS sales_taxable,
          (SELECT COALESCE(SUM(s.cgst_amount + s.sgst_amount + s.igst_amount + s.cess_amount), 0)::NUMERIC(18,2) FROM sales s
            WHERE ${sScope} AND s.status IN ${SALE_STATUS_SQL}
              AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS sales_tax,
          (SELECT COALESCE(SUM(sr.subtotal - sr.discount_amount), 0)::NUMERIC(18,2) FROM sales_returns sr
            WHERE ${srScope} AND sr.status = 'posted'
              AND ($2::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS returns_taxable,
          (SELECT COALESCE(SUM(si.quantity * si.unit_cost), 0)::NUMERIC(18,2)
            FROM sales_items si
            JOIN sales s ON s.company_id = si.company_id AND s.id = si.sale_id
            WHERE ${sScope} AND s.status IN ${SALE_STATUS_SQL}
              AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS gross_cogs,
          (SELECT COALESCE(SUM(sri.return_quantity * si.unit_cost), 0)::NUMERIC(18,2)
            FROM sales_return_items sri
            JOIN sales_returns sr ON sr.company_id = sri.company_id AND sr.id = sri.sales_return_id
            JOIN sales_items si ON si.company_id = sri.company_id AND si.id = sri.original_sale_item_id
            WHERE ${srScope} AND sr.status = 'posted' AND sri.stock_disposition = 'resalable'
              AND ($2::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE >= $2::DATE)
              AND ($3::DATE IS NULL OR (sr.return_date AT TIME ZONE $1)::DATE <= $3::DATE)) AS returned_cogs,
          (SELECT COALESCE(SUM(pi.taxable_amount), 0)::NUMERIC(18,2) FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND ($2::DATE IS NULL OR pi.invoice_date >= $2::DATE)
              AND ($3::DATE IS NULL OR pi.invoice_date <= $3::DATE)) AS purchases_taxable,
          (SELECT COALESCE(SUM(pi.freight_amount + pi.other_charges), 0)::NUMERIC(18,2) FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND ($2::DATE IS NULL OR pi.invoice_date >= $2::DATE)
              AND ($3::DATE IS NULL OR pi.invoice_date <= $3::DATE)) AS freight_and_other_charges,
          (SELECT COALESCE(SUM(pr.subtotal), 0)::NUMERIC(18,2) FROM purchase_returns pr
            WHERE ${prScope} AND pr.status = 'posted'
              AND ($2::DATE IS NULL OR pr.return_date >= $2::DATE)
              AND ($3::DATE IS NULL OR pr.return_date <= $3::DATE)) AS purchase_returns_taxable
      `,
      params
    ),
    client.query(
      `
        SELECT
          TO_CHAR((s.sale_date AT TIME ZONE $1), 'YYYY-MM') AS month_key,
          COUNT(DISTINCT s.id)::INT AS invoice_count,
          COALESCE(SUM(si.taxable_amount), 0)::NUMERIC(18,2) AS net_sales_revenue,
          COALESCE(SUM(si.quantity * si.unit_cost), 0)::NUMERIC(18,2) AS cogs_amount,
          (COALESCE(SUM(si.taxable_amount), 0) - COALESCE(SUM(si.quantity * si.unit_cost), 0))::NUMERIC(18,2) AS gross_profit
        FROM sales s
        LEFT JOIN sales_items si ON si.company_id = s.company_id AND si.sale_id = s.id
        WHERE ${sScope}
          AND s.status IN ${SALE_STATUS_SQL}
          AND ($2::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE >= $2::DATE)
          AND ($3::DATE IS NULL OR (s.sale_date AT TIME ZONE $1)::DATE <= $3::DATE)
        GROUP BY 1
        ORDER BY 1 ASC
      `,
      params
    ),
  ]);

  return {
    summary: kpiRes.rows[0] || {},
    monthlyTrend: trendRes.rows,
  };
};
