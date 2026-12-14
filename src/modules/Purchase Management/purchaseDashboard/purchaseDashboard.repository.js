import { getDatabasePool } from '../../../database/connection.js';
import { DEFAULT_PURCHASE_DASHBOARD_TIMEZONE } from './purchaseDashboard.types.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const FINALIZED_INVOICE_STATUSES_SQL = `('posted', 'partially_paid', 'paid')`;
const UNPAID_INVOICE_STATUSES_SQL = `('posted', 'partially_paid')`;

const buildScopeFilter = (
  alias,
  filters = {},
  startIdx = 1,
  { includeBranch = true } = {}
) => {
  const conditions = [];
  const values = [];
  let idx = startIdx;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`${alias}.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (includeBranch && filters.branch_id !== undefined && filters.branch_id !== null) {
    conditions.push(`${alias}.branch_id = $${idx++}`);
    values.push(filters.branch_id);
  }

  return {
    scopeSql: conditions.length ? conditions.join(' AND ') : '1=1',
    values,
    nextIdx: idx,
  };
};

const INVOICE_BALANCE_CTE = (scopeSql) => `
  invoice_balances AS (
    SELECT
      pi.id,
      pi.company_id,
      pi.branch_id,
      pi.supplier_id,
      pi.invoice_number,
      pi.supplier_invoice_number,
      pi.invoice_date,
      pi.due_date,
      pi.status,
      pi.grand_total,
      COALESCE(alloc.paid_amount, 0)::NUMERIC(18,2) AS paid_amount,
      COALESCE(ret.returned_amount, 0)::NUMERIC(18,2) AS returned_amount,
      GREATEST(
        0,
        pi.grand_total - COALESCE(alloc.paid_amount, 0) - COALESCE(ret.returned_amount, 0)
      )::NUMERIC(18,2) AS balance_due
    FROM purchase_invoices pi
    LEFT JOIN (
      SELECT
        ppa.company_id,
        ppa.purchase_invoice_id,
        COALESCE(SUM(ppa.allocated_amount), 0) AS paid_amount
      FROM purchase_payment_allocations ppa
      JOIN purchase_payments pp
        ON ppa.company_id = pp.company_id
       AND ppa.purchase_payment_id = pp.id
      WHERE pp.status = 'posted'
      GROUP BY ppa.company_id, ppa.purchase_invoice_id
    ) alloc
      ON alloc.company_id = pi.company_id
     AND alloc.purchase_invoice_id = pi.id
    LEFT JOIN (
      SELECT
        pr.company_id,
        pr.purchase_invoice_id,
        COALESCE(SUM(pr.grand_total), 0) AS returned_amount
      FROM purchase_returns pr
      WHERE pr.status = 'posted'
        AND pr.settlement_type = 'supplier_credit'
      GROUP BY pr.company_id, pr.purchase_invoice_id
    ) ret
      ON ret.company_id = pi.company_id
     AND ret.purchase_invoice_id = pi.id
    WHERE ${scopeSql}
      AND pi.status IN ${UNPAID_INVOICE_STATUSES_SQL}
  )
`;

export const fetchPurchaseSummaryRow = async (filters = {}, db = null) => {
  const client = db || getPool();
  const tz = filters.timezone || DEFAULT_PURCHASE_DASHBOARD_TIMEZONE;
  const asOfDate = filters.as_of_date || null;
  const fromDate = filters.from_date || null;
  const toDate = filters.to_date || null;

  const { scopeSql, values } = buildScopeFilter('pi', filters, 5);

  const res = await client.query(
    `
      WITH ref AS (
        SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d
      )
      SELECT
        COALESCE(SUM(pi.grand_total) FILTER (
          WHERE pi.invoice_date = ref.d
            AND pi.status IN ${FINALIZED_INVOICE_STATUSES_SQL}
        ), 0)::NUMERIC(18,2) AS today_purchase,
        COALESCE(SUM(pi.grand_total) FILTER (
          WHERE pi.invoice_date = (ref.d - INTERVAL '1 day')::DATE
            AND pi.status IN ${FINALIZED_INVOICE_STATUSES_SQL}
        ), 0)::NUMERIC(18,2) AS yesterday_purchase,
        COUNT(*) FILTER (
          WHERE pi.invoice_date = ref.d
            AND pi.status IN ${FINALIZED_INVOICE_STATUSES_SQL}
        )::INT AS today_invoice_count,
        COALESCE(SUM(pi.grand_total) FILTER (
          WHERE pi.invoice_date >= DATE_TRUNC('week', ref.d::TIMESTAMP)::DATE
            AND pi.invoice_date <= ref.d
            AND pi.status IN ${FINALIZED_INVOICE_STATUSES_SQL}
        ), 0)::NUMERIC(18,2) AS this_week_purchase,
        COALESCE(SUM(pi.grand_total) FILTER (
          WHERE pi.invoice_date >= DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE
            AND pi.invoice_date <= ref.d
            AND pi.status IN ${FINALIZED_INVOICE_STATUSES_SQL}
        ), 0)::NUMERIC(18,2) AS this_month_purchase,
        COALESCE(SUM(pi.grand_total) FILTER (
          WHERE pi.invoice_date >= (DATE_TRUNC('month', ref.d::TIMESTAMP) - INTERVAL '1 month')::DATE
            AND pi.invoice_date < DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE
            AND pi.status IN ${FINALIZED_INVOICE_STATUSES_SQL}
        ), 0)::NUMERIC(18,2) AS last_month_purchase,
        COALESCE(SUM(pi.grand_total) FILTER (
          WHERE pi.invoice_date >= DATE_TRUNC('year', ref.d::TIMESTAMP)::DATE
            AND pi.invoice_date <= ref.d
            AND pi.status IN ${FINALIZED_INVOICE_STATUSES_SQL}
        ), 0)::NUMERIC(18,2) AS this_year_purchase,
        COUNT(*) FILTER (
          WHERE pi.status IN ${FINALIZED_INVOICE_STATUSES_SQL}
            AND ($3::DATE IS NULL OR pi.invoice_date >= $3::DATE)
            AND ($4::DATE IS NULL OR pi.invoice_date <= $4::DATE)
        )::INT AS total_invoices,
        COALESCE(SUM(pi.grand_total) FILTER (
          WHERE pi.status IN ${FINALIZED_INVOICE_STATUSES_SQL}
            AND ($3::DATE IS NULL OR pi.invoice_date >= $3::DATE)
            AND ($4::DATE IS NULL OR pi.invoice_date <= $4::DATE)
        ), 0)::NUMERIC(18,2) AS total_purchase_amount,
        COUNT(*) FILTER (WHERE pi.status = 'draft')::INT AS draft_bills_count
      FROM purchase_invoices pi
      CROSS JOIN ref
      WHERE ${scopeSql}
    `,
    [asOfDate, tz, fromDate, toDate, ...values]
  );

  return res.rows[0] || {};
};

export const fetchPurchaseOrderSnapshotRow = async (filters = {}, db = null) => {
  const client = db || getPool();
  const fromDate = filters.from_date || null;
  const toDate = filters.to_date || null;
  const { scopeSql, values } = buildScopeFilter('po', filters, 3);

  const res = await client.query(
    `
      SELECT
        COUNT(*) FILTER (
          WHERE ($1::DATE IS NULL OR po.order_date >= $1::DATE)
            AND ($2::DATE IS NULL OR po.order_date <= $2::DATE)
        )::INT AS total_orders,
        COUNT(*) FILTER (WHERE po.order_status = 'draft')::INT AS draft_orders,
        COUNT(*) FILTER (WHERE po.order_status IN ('sent', 'approved'))::INT AS open_orders,
        COUNT(*) FILTER (WHERE po.order_status = 'partially_received')::INT AS partially_received_orders,
        COUNT(*) FILTER (WHERE po.order_status = 'completed')::INT AS completed_orders,
        COALESCE(SUM(po.grand_total) FILTER (
          WHERE po.order_status <> 'cancelled'
            AND ($1::DATE IS NULL OR po.order_date >= $1::DATE)
            AND ($2::DATE IS NULL OR po.order_date <= $2::DATE)
        ), 0)::NUMERIC(18,2) AS active_order_value
      FROM purchase_orders po
      WHERE ${scopeSql}
    `,
    [fromDate, toDate, ...values]
  );

  return res.rows[0] || {};
};

export const fetchPendingAndOverdueSummaryRow = async (filters = {}, db = null) => {
  const client = db || getPool();
  const tz = filters.timezone || DEFAULT_PURCHASE_DASHBOARD_TIMEZONE;
  const asOfDate = filters.as_of_date || null;
  const { scopeSql, values } = buildScopeFilter('pi', filters, 3);

  const res = await client.query(
    `
      WITH ref AS (
        SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d
      ),
      ${INVOICE_BALANCE_CTE(scopeSql)}
      SELECT
        COUNT(*) FILTER (WHERE ib.balance_due > 0)::INT AS pending_bills_count,
        COALESCE(SUM(ib.balance_due) FILTER (WHERE ib.balance_due > 0), 0)::NUMERIC(18,2) AS pending_bills_amount,
        COUNT(*) FILTER (
          WHERE ib.balance_due > 0
            AND ib.due_date IS NOT NULL
            AND ib.due_date < ref.d
        )::INT AS overdue_bills_count,
        COALESCE(SUM(ib.balance_due) FILTER (
          WHERE ib.balance_due > 0
            AND ib.due_date IS NOT NULL
            AND ib.due_date < ref.d
        ), 0)::NUMERIC(18,2) AS overdue_bills_amount,
        COUNT(*) FILTER (
          WHERE ib.balance_due > 0
            AND ib.due_date IS NOT NULL
            AND ib.due_date >= ref.d
            AND ib.due_date <= (ref.d + INTERVAL '7 days')::DATE
        )::INT AS due_soon_bills_count
      FROM invoice_balances ib
      CROSS JOIN ref
    `,
    [asOfDate, tz, ...values]
  );

  return res.rows[0] || {};
};

export const fetchOverduePurchaseInvoices = async (filters = {}, db = null) => {
  const client = db || getPool();
  const tz = filters.timezone || DEFAULT_PURCHASE_DASHBOARD_TIMEZONE;
  const asOfDate = filters.as_of_date || null;
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const { scopeSql, values, nextIdx } = buildScopeFilter('pi', filters, 3);

  const res = await client.query(
    `
      WITH ref AS (
        SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d
      ),
      ${INVOICE_BALANCE_CTE(scopeSql)}
      SELECT
        ib.id,
        ib.company_id,
        ib.branch_id,
        b.branch_code,
        b.branch_name,
        ib.supplier_id,
        s.supplier_code,
        s.supplier_name,
        s.phone AS supplier_phone,
        ib.invoice_number,
        ib.supplier_invoice_number,
        ib.invoice_date,
        ib.due_date,
        (ref.d - ib.due_date)::INT AS days_overdue,
        ib.status,
        ib.grand_total,
        ib.paid_amount,
        ib.returned_amount,
        ib.balance_due
      FROM invoice_balances ib
      CROSS JOIN ref
      JOIN suppliers s ON ib.company_id = s.company_id AND ib.supplier_id = s.id
      JOIN branches b ON ib.company_id = b.company_id AND ib.branch_id = b.id
      WHERE ib.balance_due > 0
        AND ib.due_date IS NOT NULL
        AND ib.due_date < ref.d
      ORDER BY days_overdue DESC, ib.balance_due DESC, ib.id DESC
      LIMIT $${nextIdx}
    `,
    [asOfDate, tz, ...values, limit]
  );

  return res.rows;
};

export const fetchSupplierLedgerOverviewRow = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql, values } = buildScopeFilter('st', filters, 1);

  const res = await client.query(
    `
      WITH supplier_ledger AS (
        SELECT
          st.company_id,
          st.supplier_id,
          COALESCE(SUM(st.credit_amount), 0)::NUMERIC(18,2) AS total_credit,
          COALESCE(SUM(st.debit_amount), 0)::NUMERIC(18,2) AS total_debit,
          COALESCE(SUM(st.credit_amount - st.debit_amount), 0)::NUMERIC(18,2) AS ledger_balance
        FROM supplier_transactions st
        WHERE ${scopeSql}
        GROUP BY st.company_id, st.supplier_id
      )
      SELECT
        COALESCE(SUM(ledger_balance) FILTER (WHERE ledger_balance > 0), 0)::NUMERIC(18,2) AS total_payable_owed,
        COALESCE(SUM(ledger_balance), 0)::NUMERIC(18,2) AS net_ledger_balance,
        COUNT(*) FILTER (WHERE ledger_balance > 0)::INT AS suppliers_with_outstanding_count,
        COALESCE(SUM(ABS(ledger_balance)) FILTER (WHERE ledger_balance < 0), 0)::NUMERIC(18,2) AS net_advance_suppliers_total,
        COUNT(*) FILTER (WHERE ledger_balance < 0)::INT AS suppliers_with_advance_count
      FROM supplier_ledger
    `,
    values
  );

  return res.rows[0] || {};
};

export const fetchSupplierOutstandingList = async (filters = {}, db = null) => {
  const client = db || getPool();
  const tz = filters.timezone || DEFAULT_PURCHASE_DASHBOARD_TIMEZONE;
  const asOfDate = filters.as_of_date || null;
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));

  const { scopeSql: stScope, values, nextIdx } = buildScopeFilter('st', filters, 3);
  const { scopeSql: piScope } = buildScopeFilter('pi', filters, 3);

  const res = await client.query(
    `
      WITH ref AS (
        SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d
      ),
      supplier_ledger AS (
        SELECT
          st.company_id,
          st.supplier_id,
          COALESCE(SUM(st.credit_amount), 0)::NUMERIC(18,2) AS total_credit,
          COALESCE(SUM(st.debit_amount), 0)::NUMERIC(18,2) AS total_debit,
          COALESCE(SUM(st.credit_amount - st.debit_amount), 0)::NUMERIC(18,2) AS outstanding_balance,
          MAX(st.transaction_date) AS last_transaction_date
        FROM supplier_transactions st
        WHERE ${stScope}
        GROUP BY st.company_id, st.supplier_id
      ),
      ${INVOICE_BALANCE_CTE(piScope)},
      invoice_summary AS (
        SELECT
          ib.company_id,
          ib.supplier_id,
          COUNT(*) FILTER (WHERE ib.balance_due > 0)::INT AS unpaid_invoice_count,
          COALESCE(SUM(ib.balance_due) FILTER (WHERE ib.balance_due > 0), 0)::NUMERIC(18,2) AS unpaid_invoice_balance,
          COUNT(*) FILTER (
            WHERE ib.balance_due > 0
              AND ib.due_date IS NOT NULL
              AND ib.due_date < ref.d
          )::INT AS overdue_invoice_count,
          COALESCE(SUM(ib.balance_due) FILTER (
            WHERE ib.balance_due > 0
              AND ib.due_date IS NOT NULL
              AND ib.due_date < ref.d
          ), 0)::NUMERIC(18,2) AS overdue_amount
        FROM invoice_balances ib
        CROSS JOIN ref
        GROUP BY ib.company_id, ib.supplier_id
      )
      SELECT
        s.id AS supplier_id,
        s.supplier_code,
        s.supplier_name,
        s.contact_person,
        s.phone,
        s.status,
        s.credit_limit,
        s.credit_days,
        sl.total_credit,
        sl.total_debit,
        sl.outstanding_balance,
        sl.last_transaction_date,
        COALESCE(inv.unpaid_invoice_count, 0)::INT AS unpaid_invoice_count,
        COALESCE(inv.unpaid_invoice_balance, 0)::NUMERIC(18,2) AS unpaid_invoice_balance,
        COALESCE(inv.overdue_invoice_count, 0)::INT AS overdue_invoice_count,
        COALESCE(inv.overdue_amount, 0)::NUMERIC(18,2) AS overdue_amount
      FROM supplier_ledger sl
      JOIN suppliers s ON sl.company_id = s.company_id AND sl.supplier_id = s.id
      LEFT JOIN invoice_summary inv
        ON inv.company_id = sl.company_id
       AND inv.supplier_id = sl.supplier_id
      WHERE sl.outstanding_balance > 0
      ORDER BY sl.outstanding_balance DESC, overdue_amount DESC, s.supplier_name ASC
      LIMIT $${nextIdx}
    `,
    [asOfDate, tz, ...values, limit]
  );

  return res.rows;
};

export const fetchMostPurchasedProducts = async (filters = {}, db = null) => {
  const client = db || getPool();
  const fromDate = filters.from_date || null;
  const toDate = filters.to_date || null;
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 10));
  const { scopeSql, values, nextIdx } = buildScopeFilter('pi', filters, 3);

  const res = await client.query(
    `
      SELECT
        pii.product_id,
        pii.variant_id,
        MAX(p.product_code) AS product_code,
        COALESCE(MAX(p.product_name), MAX(pii.product_name_snapshot), 'Product') AS product_name,
        MAX(pv.variant_code) AS variant_code,
        COALESCE(MAX(pv.variant_name), MAX(pii.variant_name_snapshot)) AS variant_name,
        COALESCE(MAX(pii.sku_snapshot), MAX(pv.variant_code)) AS sku,
        MAX(u.unit_code) AS unit_code,
        COUNT(DISTINCT pi.id)::INT AS purchase_count,
        COUNT(*)::INT AS line_count,
        COALESCE(SUM(pii.quantity), 0)::NUMERIC(18,3) AS total_quantity,
        COALESCE(SUM(pii.line_total), 0)::NUMERIC(18,2) AS total_spend,
        CASE
          WHEN COALESCE(SUM(pii.quantity), 0) > 0
          THEN ROUND(SUM(pii.line_total) / SUM(pii.quantity), 2)
          ELSE 0
        END::NUMERIC(18,2) AS avg_unit_cost,
        MAX(pi.invoice_date) AS last_purchased_date
      FROM purchase_invoice_items pii
      JOIN purchase_invoices pi
        ON pii.company_id = pi.company_id
       AND pii.purchase_invoice_id = pi.id
      LEFT JOIN products p ON pii.product_id = p.id
      LEFT JOIN product_variants pv ON pii.variant_id = pv.id
      LEFT JOIN units u ON pii.unit_id = u.id
      WHERE ${scopeSql}
        AND pi.status IN ${FINALIZED_INVOICE_STATUSES_SQL}
        AND ($1::DATE IS NULL OR pi.invoice_date >= $1::DATE)
        AND ($2::DATE IS NULL OR pi.invoice_date <= $2::DATE)
      GROUP BY pii.product_id, pii.variant_id
      ORDER BY purchase_count DESC, total_quantity DESC, total_spend DESC
      LIMIT $${nextIdx}
    `,
    [fromDate, toDate, ...values, limit]
  );

  return res.rows;
};

export const fetchStockReceivedSummaryRow = async (filters = {}, db = null) => {
  const client = db || getPool();
  const tz = filters.timezone || DEFAULT_PURCHASE_DASHBOARD_TIMEZONE;
  const asOfDate = filters.as_of_date || null;
  const fromDate = filters.from_date || null;
  const toDate = filters.to_date || null;
  const { scopeSql, values } = buildScopeFilter('gr', filters, 5);

  const res = await client.query(
    `
      WITH ref AS (
        SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d
      ),
      grn_agg AS (
        SELECT
          gr.id,
          gr.receipt_date,
          gr.status,
          COALESCE(SUM(gri.received_quantity), 0)::NUMERIC(18,3) AS received_qty,
          COALESCE(SUM(gri.accepted_quantity), 0)::NUMERIC(18,3) AS accepted_qty,
          COALESCE(SUM(gri.rejected_quantity), 0)::NUMERIC(18,3) AS rejected_qty,
          COALESCE(SUM(gri.accepted_quantity * gri.unit_cost), 0)::NUMERIC(18,2) AS received_value
        FROM goods_receipts gr
        LEFT JOIN goods_receipt_items gri
          ON gri.company_id = gr.company_id
         AND gri.goods_receipt_id = gr.id
        WHERE ${scopeSql}
        GROUP BY gr.id, gr.receipt_date, gr.status
      )
      SELECT
        COUNT(*) FILTER (
          WHERE g.status = 'posted'
            AND ($3::DATE IS NULL OR g.receipt_date >= $3::DATE)
            AND ($4::DATE IS NULL OR g.receipt_date <= $4::DATE)
        )::INT AS total_grn_count,
        COUNT(*) FILTER (WHERE g.status = 'draft')::INT AS draft_grn_count,
        COALESCE(SUM(g.received_qty) FILTER (
          WHERE g.status = 'posted'
            AND ($3::DATE IS NULL OR g.receipt_date >= $3::DATE)
            AND ($4::DATE IS NULL OR g.receipt_date <= $4::DATE)
        ), 0)::NUMERIC(18,3) AS total_received_qty,
        COALESCE(SUM(g.accepted_qty) FILTER (
          WHERE g.status = 'posted'
            AND ($3::DATE IS NULL OR g.receipt_date >= $3::DATE)
            AND ($4::DATE IS NULL OR g.receipt_date <= $4::DATE)
        ), 0)::NUMERIC(18,3) AS total_accepted_qty,
        COALESCE(SUM(g.rejected_qty) FILTER (
          WHERE g.status = 'posted'
            AND ($3::DATE IS NULL OR g.receipt_date >= $3::DATE)
            AND ($4::DATE IS NULL OR g.receipt_date <= $4::DATE)
        ), 0)::NUMERIC(18,3) AS total_rejected_qty,
        COALESCE(SUM(g.received_value) FILTER (
          WHERE g.status = 'posted'
            AND ($3::DATE IS NULL OR g.receipt_date >= $3::DATE)
            AND ($4::DATE IS NULL OR g.receipt_date <= $4::DATE)
        ), 0)::NUMERIC(18,2) AS total_received_value,
        COUNT(*) FILTER (WHERE g.status = 'posted' AND g.receipt_date = ref.d)::INT AS today_grn_count,
        COALESCE(SUM(g.accepted_qty) FILTER (
          WHERE g.status = 'posted' AND g.receipt_date = ref.d
        ), 0)::NUMERIC(18,3) AS today_accepted_qty,
        COALESCE(SUM(g.accepted_qty) FILTER (
          WHERE g.status = 'posted'
            AND g.receipt_date >= DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE
            AND g.receipt_date <= ref.d
        ), 0)::NUMERIC(18,3) AS this_month_accepted_qty,
        COALESCE(SUM(g.received_value) FILTER (
          WHERE g.status = 'posted'
            AND g.receipt_date >= DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE
            AND g.receipt_date <= ref.d
        ), 0)::NUMERIC(18,2) AS this_month_received_value,
        COALESCE(SUM(g.accepted_qty) FILTER (
          WHERE g.status = 'posted'
            AND g.receipt_date >= DATE_TRUNC('year', ref.d::TIMESTAMP)::DATE
            AND g.receipt_date <= ref.d
        ), 0)::NUMERIC(18,3) AS this_year_accepted_qty
      FROM grn_agg g
      CROSS JOIN ref
    `,
    [asOfDate, tz, fromDate, toDate, ...values]
  );

  return res.rows[0] || {};
};

export const fetchPurchaseReturnsSummaryRow = async (filters = {}, db = null) => {
  const client = db || getPool();
  const tz = filters.timezone || DEFAULT_PURCHASE_DASHBOARD_TIMEZONE;
  const asOfDate = filters.as_of_date || null;
  const fromDate = filters.from_date || null;
  const toDate = filters.to_date || null;
  const { scopeSql, values } = buildScopeFilter('pr', filters, 5);

  const res = await client.query(
    `
      WITH ref AS (
        SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d
      ),
      ret_with_qty AS (
        SELECT
          pr.id,
          pr.return_date,
          pr.settlement_type,
          pr.status,
          pr.grand_total,
          COALESCE(SUM(pri.quantity), 0)::NUMERIC(18,3) AS return_qty
        FROM purchase_returns pr
        LEFT JOIN purchase_return_items pri
          ON pri.company_id = pr.company_id
         AND pri.purchase_return_id = pr.id
        WHERE ${scopeSql}
        GROUP BY pr.id, pr.return_date, pr.settlement_type, pr.status, pr.grand_total
      )
      SELECT
        COUNT(*) FILTER (
          WHERE r.status = 'posted'
            AND ($3::DATE IS NULL OR r.return_date >= $3::DATE)
            AND ($4::DATE IS NULL OR r.return_date <= $4::DATE)
        )::INT AS total_returns_count,
        COUNT(*) FILTER (WHERE r.status = 'draft')::INT AS draft_returns_count,
        COALESCE(SUM(r.return_qty) FILTER (
          WHERE r.status = 'posted'
            AND ($3::DATE IS NULL OR r.return_date >= $3::DATE)
            AND ($4::DATE IS NULL OR r.return_date <= $4::DATE)
        ), 0)::NUMERIC(18,3) AS total_returned_qty,
        COALESCE(SUM(r.grand_total) FILTER (
          WHERE r.status = 'posted'
            AND ($3::DATE IS NULL OR r.return_date >= $3::DATE)
            AND ($4::DATE IS NULL OR r.return_date <= $4::DATE)
        ), 0)::NUMERIC(18,2) AS total_returned_amount,
        COALESCE(SUM(r.grand_total) FILTER (
          WHERE r.status = 'posted' AND r.return_date = ref.d
        ), 0)::NUMERIC(18,2) AS today_returned_amount,
        COALESCE(SUM(r.grand_total) FILTER (
          WHERE r.status = 'posted'
            AND r.return_date >= DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE
            AND r.return_date <= ref.d
        ), 0)::NUMERIC(18,2) AS this_month_returned_amount,
        COALESCE(SUM(r.grand_total) FILTER (
          WHERE r.status = 'posted'
            AND r.return_date >= DATE_TRUNC('year', ref.d::TIMESTAMP)::DATE
            AND r.return_date <= ref.d
        ), 0)::NUMERIC(18,2) AS this_year_returned_amount,
        COALESCE(SUM(r.grand_total) FILTER (
          WHERE r.status = 'posted'
            AND r.settlement_type = 'supplier_credit'
            AND ($3::DATE IS NULL OR r.return_date >= $3::DATE)
            AND ($4::DATE IS NULL OR r.return_date <= $4::DATE)
        ), 0)::NUMERIC(18,2) AS supplier_credit_amount,
        COALESCE(SUM(r.grand_total) FILTER (
          WHERE r.status = 'posted'
            AND r.settlement_type = 'refund'
            AND ($3::DATE IS NULL OR r.return_date >= $3::DATE)
            AND ($4::DATE IS NULL OR r.return_date <= $4::DATE)
        ), 0)::NUMERIC(18,2) AS refund_amount,
        COALESCE(SUM(r.grand_total) FILTER (
          WHERE r.status = 'posted'
            AND r.settlement_type = 'replacement'
            AND ($3::DATE IS NULL OR r.return_date >= $3::DATE)
            AND ($4::DATE IS NULL OR r.return_date <= $4::DATE)
        ), 0)::NUMERIC(18,2) AS replacement_amount
      FROM ret_with_qty r
      CROSS JOIN ref
    `,
    [asOfDate, tz, fromDate, toDate, ...values]
  );

  return res.rows[0] || {};
};

export const fetchSupplierWisePurchaseReturns = async (filters = {}, db = null) => {
  const client = db || getPool();
  const fromDate = filters.from_date || null;
  const toDate = filters.to_date || null;
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 20));
  const { scopeSql, values, nextIdx } = buildScopeFilter('pr', filters, 3);

  const res = await client.query(
    `
      WITH return_item_qty AS (
        SELECT
          pri.company_id,
          pri.purchase_return_id,
          COALESCE(SUM(pri.quantity), 0)::NUMERIC(18,3) AS item_qty
        FROM purchase_return_items pri
        GROUP BY pri.company_id, pri.purchase_return_id
      )
      SELECT
        s.id AS supplier_id,
        s.supplier_code,
        s.supplier_name,
        COUNT(*)::INT AS return_count,
        COALESCE(SUM(riq.item_qty), 0)::NUMERIC(18,3) AS returned_qty,
        COALESCE(SUM(pr.grand_total), 0)::NUMERIC(18,2) AS total_return_amount,
        COALESCE(SUM(pr.grand_total) FILTER (WHERE pr.settlement_type = 'supplier_credit'), 0)::NUMERIC(18,2) AS supplier_credit_amount,
        COALESCE(SUM(pr.grand_total) FILTER (WHERE pr.settlement_type = 'refund'), 0)::NUMERIC(18,2) AS refund_amount,
        COALESCE(SUM(pr.grand_total) FILTER (WHERE pr.settlement_type = 'replacement'), 0)::NUMERIC(18,2) AS replacement_amount,
        MAX(pr.return_date) AS last_return_date
      FROM purchase_returns pr
      JOIN suppliers s ON pr.company_id = s.company_id AND pr.supplier_id = s.id
      LEFT JOIN return_item_qty riq
        ON riq.company_id = pr.company_id
       AND riq.purchase_return_id = pr.id
      WHERE ${scopeSql}
        AND pr.status = 'posted'
        AND ($1::DATE IS NULL OR pr.return_date >= $1::DATE)
        AND ($2::DATE IS NULL OR pr.return_date <= $2::DATE)
      GROUP BY s.id, s.supplier_code, s.supplier_name
      ORDER BY total_return_amount DESC, return_count DESC
      LIMIT $${nextIdx}
    `,
    [fromDate, toDate, ...values, limit]
  );

  return res.rows;
};

export const fetchSupplierCountsRow = async (filters = {}, db = null) => {
  const client = db || getPool();
  const tz = filters.timezone || DEFAULT_PURCHASE_DASHBOARD_TIMEZONE;
  const asOfDate = filters.as_of_date || null;
  const { scopeSql, values } = buildScopeFilter('s', filters, 3, { includeBranch: false });

  const res = await client.query(
    `
      WITH ref AS (
        SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d
      )
      SELECT
        COUNT(*)::INT AS total_suppliers,
        COUNT(*) FILTER (WHERE s.status = 'active')::INT AS active_suppliers,
        COUNT(*) FILTER (WHERE s.status = 'inactive')::INT AS inactive_suppliers,
        COUNT(*) FILTER (WHERE s.status = 'blocked')::INT AS blocked_suppliers,
        COUNT(*) FILTER (
          WHERE (s.created_at AT TIME ZONE $2)::DATE >= DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE
            AND (s.created_at AT TIME ZONE $2)::DATE <= ref.d
        )::INT AS new_suppliers_this_month,
        COUNT(*) FILTER (
          WHERE (s.created_at AT TIME ZONE $2)::DATE = ref.d
        )::INT AS new_suppliers_today
      FROM suppliers s
      CROSS JOIN ref
      WHERE ${scopeSql}
    `,
    [asOfDate, tz, ...values]
  );

  return res.rows[0] || {};
};

export const fetchTopSuppliersByPurchaseValue = async (filters = {}, db = null) => {
  const client = db || getPool();
  const fromDate = filters.from_date || null;
  const toDate = filters.to_date || null;
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 10));

  const { scopeSql: piScope, values, nextIdx } = buildScopeFilter('pi', filters, 3);
  const { scopeSql: stScope } = buildScopeFilter('st', filters, 3);

  const res = await client.query(
    `
      WITH supplier_ledger AS (
        SELECT
          st.company_id,
          st.supplier_id,
          COALESCE(SUM(st.credit_amount - st.debit_amount), 0)::NUMERIC(18,2) AS outstanding_balance
        FROM supplier_transactions st
        WHERE ${stScope}
        GROUP BY st.company_id, st.supplier_id
      )
      SELECT
        s.id AS supplier_id,
        s.supplier_code,
        s.supplier_name,
        s.supplier_type,
        s.phone,
        s.status,
        COUNT(DISTINCT pi.id)::INT AS invoice_count,
        COALESCE(SUM(pi.grand_total), 0)::NUMERIC(18,2) AS total_purchase_value,
        COALESCE(SUM(pi.cgst_amount + pi.sgst_amount + pi.igst_amount + pi.cess_amount), 0)::NUMERIC(18,2) AS total_tax_amount,
        GREATEST(0, COALESCE(MAX(sl.outstanding_balance), 0))::NUMERIC(18,2) AS outstanding_balance,
        MAX(pi.invoice_date) AS last_purchase_date
      FROM purchase_invoices pi
      JOIN suppliers s ON pi.company_id = s.company_id AND pi.supplier_id = s.id
      LEFT JOIN supplier_ledger sl
        ON sl.company_id = s.company_id
       AND sl.supplier_id = s.id
      WHERE ${piScope}
        AND pi.status IN ${FINALIZED_INVOICE_STATUSES_SQL}
        AND ($1::DATE IS NULL OR pi.invoice_date >= $1::DATE)
        AND ($2::DATE IS NULL OR pi.invoice_date <= $2::DATE)
      GROUP BY s.id, s.supplier_code, s.supplier_name, s.supplier_type, s.phone, s.status
      ORDER BY total_purchase_value DESC, invoice_count DESC
      LIMIT $${nextIdx}
    `,
    [fromDate, toDate, ...values, limit]
  );

  return res.rows;
};

export const fetchSupplierAdvancePayments = async (filters = {}, db = null) => {
  const client = db || getPool();
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 15));
  const { scopeSql, values, nextIdx } = buildScopeFilter('pp', filters, 1);

  const summaryRes = await client.query(
    `
      WITH payment_alloc AS (
        SELECT
          pp.id,
          pp.company_id,
          pp.supplier_id,
          pp.amount,
          COALESCE(SUM(ppa.allocated_amount), 0)::NUMERIC(18,2) AS allocated_amount,
          GREATEST(0, pp.amount - COALESCE(SUM(ppa.allocated_amount), 0))::NUMERIC(18,2) AS unallocated_amount
        FROM purchase_payments pp
        LEFT JOIN purchase_payment_allocations ppa
          ON ppa.company_id = pp.company_id
         AND ppa.purchase_payment_id = pp.id
        WHERE ${scopeSql}
          AND pp.status = 'posted'
        GROUP BY pp.id, pp.company_id, pp.supplier_id, pp.amount
      )
      SELECT
        COALESCE(SUM(unallocated_amount), 0)::NUMERIC(18,2) AS unallocated_payments_total,
        COUNT(*) FILTER (WHERE unallocated_amount > 0)::INT AS unallocated_vouchers_count,
        COUNT(DISTINCT supplier_id) FILTER (WHERE unallocated_amount > 0)::INT AS suppliers_with_unallocated_count
      FROM payment_alloc
    `,
    values
  );

  const rowsRes = await client.query(
    `
      SELECT
        pp.id,
        pp.company_id,
        pp.branch_id,
        b.branch_name,
        pp.supplier_id,
        s.supplier_code,
        s.supplier_name,
        pp.payment_number,
        pp.payment_date,
        pp.payment_method,
        pp.reference_number,
        pp.amount::NUMERIC(18,2) AS amount,
        COALESCE(SUM(ppa.allocated_amount), 0)::NUMERIC(18,2) AS allocated_amount,
        GREATEST(0, pp.amount - COALESCE(SUM(ppa.allocated_amount), 0))::NUMERIC(18,2) AS unallocated_amount,
        pp.notes
      FROM purchase_payments pp
      JOIN suppliers s ON pp.company_id = s.company_id AND pp.supplier_id = s.id
      JOIN branches b ON pp.company_id = b.company_id AND pp.branch_id = b.id
      LEFT JOIN purchase_payment_allocations ppa
        ON ppa.company_id = pp.company_id
       AND ppa.purchase_payment_id = pp.id
      WHERE ${scopeSql}
        AND pp.status = 'posted'
      GROUP BY
        pp.id, pp.company_id, pp.branch_id, b.branch_name,
        pp.supplier_id, s.supplier_code, s.supplier_name,
        pp.payment_number, pp.payment_date, pp.payment_method,
        pp.reference_number, pp.amount, pp.notes
      HAVING (pp.amount - COALESCE(SUM(ppa.allocated_amount), 0)) > 0
      ORDER BY unallocated_amount DESC, pp.payment_date DESC, pp.id DESC
      LIMIT $${nextIdx}
    `,
    [...values, limit]
  );

  return {
    summary: summaryRes.rows[0] || {},
    rows: rowsRes.rows,
  };
};

export const fetchSupplierAdvanceLedgerSuppliers = async (filters = {}, db = null) => {
  const client = db || getPool();
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 15));
  const { scopeSql, values, nextIdx } = buildScopeFilter('st', filters, 1);

  const res = await client.query(
    `
      SELECT
        s.id AS supplier_id,
        s.supplier_code,
        s.supplier_name,
        s.phone,
        ABS(SUM(st.credit_amount - st.debit_amount))::NUMERIC(18,2) AS advance_balance,
        MAX(st.transaction_date) AS last_transaction_date
      FROM supplier_transactions st
      JOIN suppliers s ON st.company_id = s.company_id AND st.supplier_id = s.id
      WHERE ${scopeSql}
      GROUP BY s.id, s.supplier_code, s.supplier_name, s.phone
      HAVING SUM(st.credit_amount - st.debit_amount) < 0
      ORDER BY advance_balance DESC
      LIMIT $${nextIdx}
    `,
    [...values, limit]
  );

  return res.rows;
};

export const fetchSupplierPaymentHistory = async (filters = {}, db = null) => {
  const client = db || getPool();
  const tz = filters.timezone || DEFAULT_PURCHASE_DASHBOARD_TIMEZONE;
  const asOfDate = filters.as_of_date || null;
  const fromDate = filters.from_date || null;
  const toDate = filters.to_date || null;
  const limit = Math.min(100, Math.max(1, Number(filters.limit) || 15));
  const { scopeSql, values } = buildScopeFilter('pp', filters, 5);
  const { scopeSql: rowScopeSql, values: rowValues, nextIdx: rowNextIdx } = buildScopeFilter(
    'pp',
    filters,
    3
  );

  const summaryRes = await client.query(
    `
      WITH ref AS (
        SELECT COALESCE($1::DATE, (NOW() AT TIME ZONE $2)::DATE) AS d
      )
      SELECT
        COUNT(*) FILTER (
          WHERE pp.status = 'posted'
            AND ($3::DATE IS NULL OR pp.payment_date >= $3::DATE)
            AND ($4::DATE IS NULL OR pp.payment_date <= $4::DATE)
        )::INT AS posted_payment_count,
        COALESCE(SUM(pp.amount) FILTER (
          WHERE pp.status = 'posted'
            AND ($3::DATE IS NULL OR pp.payment_date >= $3::DATE)
            AND ($4::DATE IS NULL OR pp.payment_date <= $4::DATE)
        ), 0)::NUMERIC(18,2) AS total_paid_amount,
        COALESCE(SUM(pp.amount) FILTER (
          WHERE pp.status = 'posted' AND pp.payment_date = ref.d
        ), 0)::NUMERIC(18,2) AS today_paid_amount,
        COALESCE(SUM(pp.amount) FILTER (
          WHERE pp.status = 'posted'
            AND pp.payment_date >= DATE_TRUNC('month', ref.d::TIMESTAMP)::DATE
            AND pp.payment_date <= ref.d
        ), 0)::NUMERIC(18,2) AS this_month_paid_amount
      FROM purchase_payments pp
      CROSS JOIN ref
      WHERE ${scopeSql}
    `,
    [asOfDate, tz, fromDate, toDate, ...values]
  );

  const rowsRes = await client.query(
    `
      SELECT
        pp.id,
        pp.company_id,
        pp.branch_id,
        b.branch_code,
        b.branch_name,
        pp.supplier_id,
        s.supplier_code,
        s.supplier_name,
        pp.payment_number,
        pp.payment_date,
        pp.payment_method,
        pp.amount::NUMERIC(18,2) AS amount,
        pp.reference_number,
        pp.status,
        pp.notes,
        COALESCE(SUM(ppa.allocated_amount), 0)::NUMERIC(18,2) AS allocated_amount,
        GREATEST(0, pp.amount - COALESCE(SUM(ppa.allocated_amount), 0))::NUMERIC(18,2) AS unallocated_amount
      FROM purchase_payments pp
      JOIN suppliers s ON pp.company_id = s.company_id AND pp.supplier_id = s.id
      JOIN branches b ON pp.company_id = b.company_id AND pp.branch_id = b.id
      LEFT JOIN purchase_payment_allocations ppa
        ON ppa.company_id = pp.company_id
       AND ppa.purchase_payment_id = pp.id
      WHERE ${rowScopeSql}
        AND pp.status <> 'cancelled'
        AND ($1::DATE IS NULL OR pp.payment_date >= $1::DATE)
        AND ($2::DATE IS NULL OR pp.payment_date <= $2::DATE)
      GROUP BY
        pp.id, pp.company_id, pp.branch_id, b.branch_code, b.branch_name,
        pp.supplier_id, s.supplier_code, s.supplier_name,
        pp.payment_number, pp.payment_date, pp.payment_method,
        pp.amount, pp.reference_number, pp.status, pp.notes
      ORDER BY pp.payment_date DESC, pp.id DESC
      LIMIT $${rowNextIdx}
    `,
    [fromDate, toDate, ...rowValues, limit]
  );

  return {
    summary: summaryRes.rows[0] || {},
    rows: rowsRes.rows,
  };
};

export const fetchDailyPurchaseTrend = async (filters = {}, db = null) => {
  const client = db || getPool();
  const tz = filters.timezone || DEFAULT_PURCHASE_DASHBOARD_TIMEZONE;
  const days = Math.max(1, Number(filters.days) || 30);
  const asOfDate = filters.as_of_date || null;
  const fromDate = filters.from_date || null;
  const toDate = filters.to_date || null;

  const { scopeSql: piScope, values } = buildScopeFilter('pi', filters, 6);
  const { scopeSql: prScope } = buildScopeFilter('pr', filters, 6);

  const res = await client.query(
    `
      WITH bounds AS (
        SELECT
          COALESCE(
            $2::DATE,
            COALESCE($3::DATE, $4::DATE, (NOW() AT TIME ZONE $1)::DATE) - ($5::INT - 1)
          ) AS start_d,
          COALESCE($3::DATE, $4::DATE, (NOW() AT TIME ZONE $1)::DATE) AS end_d
      ),
      days_series AS (
        SELECT generate_series(bounds.start_d, bounds.end_d, INTERVAL '1 day')::DATE AS purchase_day
        FROM bounds
      ),
      daily_purchases AS (
        SELECT
          pi.invoice_date AS purchase_day,
          COUNT(*)::INT AS invoice_count,
          COALESCE(SUM(pi.grand_total), 0)::NUMERIC(18,2) AS gross_purchase
        FROM purchase_invoices pi
        CROSS JOIN bounds
        WHERE ${piScope}
          AND pi.status IN ${FINALIZED_INVOICE_STATUSES_SQL}
          AND pi.invoice_date BETWEEN bounds.start_d AND bounds.end_d
        GROUP BY 1
      ),
      daily_returns AS (
        SELECT
          pr.return_date AS return_day,
          COALESCE(SUM(pr.grand_total), 0)::NUMERIC(18,2) AS returns_amount
        FROM purchase_returns pr
        CROSS JOIN bounds
        WHERE ${prScope}
          AND pr.status = 'posted'
          AND pr.return_date BETWEEN bounds.start_d AND bounds.end_d
        GROUP BY 1
      )
      SELECT
        ds.purchase_day,
        COALESCE(dp.invoice_count, 0)::INT AS invoice_count,
        COALESCE(dp.gross_purchase, 0)::NUMERIC(18,2) AS gross_purchase,
        COALESCE(dr.returns_amount, 0)::NUMERIC(18,2) AS returns_amount
      FROM days_series ds
      LEFT JOIN daily_purchases dp ON ds.purchase_day = dp.purchase_day
      LEFT JOIN daily_returns dr ON ds.purchase_day = dr.return_day
      ORDER BY ds.purchase_day ASC
    `,
    [tz, fromDate, toDate, asOfDate, days, ...values]
  );

  return res.rows;
};
