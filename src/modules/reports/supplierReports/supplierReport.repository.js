import { getDatabasePool } from '../../../database/connection.js';
import {
  FINALIZED_PURCHASE_INVOICE_STATUSES,
  FINALIZED_PURCHASE_ORDER_STATUSES,
} from '../shared/reports.types.js';
import { buildScopeSql } from '../shared/reports.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const PI_STATUS_SQL = `(${FINALIZED_PURCHASE_INVOICE_STATUSES.map((s) => `'${s}'`).join(', ')})`;
const PO_STATUS_SQL = `(${FINALIZED_PURCHASE_ORDER_STATUSES.map((s) => `'${s}'`).join(', ')})`;

export const fetchSupplierPurchasesReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: piScope, values: baseVals, nextIdx } = buildScopeSql('pi', filters, 3);
  const poScope = buildScopeSql('po', filters, 3).scopeSql;
  const prScope = buildScopeSql('pr', filters, 3).scopeSql;

  const extraConds = [];
  const extraVals = [];
  let idx = nextIdx;

  if (filters.supplier_id) {
    extraConds.push(`sup.id = $${idx++}`);
    extraVals.push(filters.supplier_id);
  }
  if (filters.supplier_group_id) {
    extraConds.push(`sup.supplier_group_id = $${idx++}`);
    extraVals.push(filters.supplier_group_id);
  }
  if (filters.search) {
    extraConds.push(`(sup.supplier_name ILIKE $${idx} OR sup.supplier_code ILIKE $${idx} OR COALESCE(sup.gstin, '') ILIKE $${idx})`);
    extraVals.push(`%${filters.search}%`);
    idx++;
  }
  const extraSql = extraConds.length ? `AND ${extraConds.join(' AND ')}` : '';
  const allParams = [filters.from_date, filters.to_date, ...baseVals, ...extraVals];

  const baseCte = `
    WITH po_agg AS (
      SELECT po.supplier_id, COUNT(*)::INT AS po_count
      FROM purchase_orders po
      WHERE ${poScope}
        AND po.order_status IN ${PO_STATUS_SQL}
        AND ($1::DATE IS NULL OR po.order_date >= $1::DATE)
        AND ($2::DATE IS NULL OR po.order_date <= $2::DATE)
      GROUP BY po.supplier_id
    ),
    pi_agg AS (
      SELECT
        pi.supplier_id,
        COUNT(*)::INT AS invoice_count,
        COALESCE(SUM(pi.taxable_amount), 0)::NUMERIC(18,2) AS taxable_amount,
        COALESCE(SUM(pi.cgst_amount + pi.sgst_amount + pi.igst_amount + pi.cess_amount), 0)::NUMERIC(18,2) AS tax_amount,
        COALESCE(SUM(pi.grand_total), 0)::NUMERIC(18,2) AS gross_purchases,
        MAX(pi.invoice_date) AS last_purchase_date
      FROM purchase_invoices pi
      WHERE ${piScope}
        AND pi.status IN ${PI_STATUS_SQL}
        AND ($1::DATE IS NULL OR pi.invoice_date >= $1::DATE)
        AND ($2::DATE IS NULL OR pi.invoice_date <= $2::DATE)
      GROUP BY pi.supplier_id
    ),
    pr_agg AS (
      SELECT
        pr.supplier_id,
        COUNT(*)::INT AS return_count,
        COALESCE(SUM(pr.grand_total), 0)::NUMERIC(18,2) AS returns_amount
      FROM purchase_returns pr
      WHERE ${prScope}
        AND pr.status = 'posted'
        AND ($1::DATE IS NULL OR pr.return_date >= $1::DATE)
        AND ($2::DATE IS NULL OR pr.return_date <= $2::DATE)
      GROUP BY pr.supplier_id
    ),
    combined AS (
      SELECT
        sup.id AS supplier_id,
        sup.supplier_code,
        sup.supplier_name,
        sg.group_name,
        sup.gstin,
        sup.phone,
        COALESCE(poa.po_count, 0)::INT AS po_count,
        pia.invoice_count,
        pia.taxable_amount,
        pia.tax_amount,
        pia.gross_purchases,
        COALESCE(pra.return_count, 0)::INT AS return_count,
        COALESCE(pra.returns_amount, 0)::NUMERIC(18,2) AS returns_amount,
        (pia.gross_purchases - COALESCE(pra.returns_amount, 0))::NUMERIC(18,2) AS net_purchases,
        pia.last_purchase_date
      FROM pi_agg pia
      JOIN suppliers sup ON sup.id = pia.supplier_id
      LEFT JOIN supplier_groups sg ON sg.company_id = sup.company_id AND sg.id = sup.supplier_group_id
      LEFT JOIN po_agg poa ON poa.supplier_id = sup.id
      LEFT JOIN pr_agg pra ON pra.supplier_id = sup.id
      WHERE 1=1 ${extraSql}
    )
  `;

  const [summaryRes, rowsRes] = await Promise.all([
    client.query(
      `${baseCte}
       SELECT COUNT(*)::INT AS total_suppliers,
              COALESCE(SUM(invoice_count), 0)::INT AS total_invoices,
              COALESCE(SUM(gross_purchases), 0)::NUMERIC(18,2) AS total_gross_purchases,
              COALESCE(SUM(returns_amount), 0)::NUMERIC(18,2) AS total_returns_amount,
              COALESCE(SUM(net_purchases), 0)::NUMERIC(18,2) AS total_net_purchases
       FROM combined`,
      allParams
    ),
    client.query(
      `${baseCte}
       SELECT * FROM combined
       ORDER BY net_purchases DESC, invoice_count DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...allParams, filters.limit, filters.offset]
    ),
  ]);

  const summary = summaryRes.rows[0] || {};
  return { rows: rowsRes.rows, total: Number(summary.total_suppliers || 0), summary };
};

export const fetchSupplierDueReport = async (filters = {}, db = null) => {
  const client = db || getPool();
  const conds = [];
  const vals = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conds.push(`sup.company_id = $${idx++}`);
    vals.push(filters.company_id);
  }
  if (filters.supplier_group_id) {
    conds.push(`sup.supplier_group_id = $${idx++}`);
    vals.push(filters.supplier_group_id);
  }
  if (filters.search) {
    conds.push(`(sup.supplier_name ILIKE $${idx} OR sup.supplier_code ILIKE $${idx} OR COALESCE(sup.phone, '') ILIKE $${idx})`);
    vals.push(`%${filters.search}%`);
    idx++;
  }

  const branchCond = filters.branch_id
    ? `AND st.branch_id = $${idx++}`
    : '';
  if (filters.branch_id) vals.push(filters.branch_id);

  const havingSql = filters.include_zero
    ? ''
    : `HAVING COALESCE(SUM(st.credit_amount - st.debit_amount), 0) > 0`;

  const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const baseCte = `
    WITH balances AS (
      SELECT
        sup.id AS supplier_id,
        sup.supplier_code,
        sup.supplier_name,
        sup.supplier_type,
        sup.phone,
        sup.gstin,
        sup.credit_limit,
        sup.credit_days,
        sup.status,
        sg.group_name,
        COALESCE(SUM(st.credit_amount), 0)::NUMERIC(18,2) AS total_credits,
        COALESCE(SUM(st.debit_amount), 0)::NUMERIC(18,2) AS total_debits,
        COALESCE(SUM(st.credit_amount - st.debit_amount), 0)::NUMERIC(18,2) AS balance_payable,
        MAX(st.transaction_date) AS last_transaction_date
      FROM suppliers sup
      LEFT JOIN supplier_groups sg ON sg.company_id = sup.company_id AND sg.id = sup.supplier_group_id
      LEFT JOIN supplier_transactions st
        ON st.company_id = sup.company_id
       AND st.supplier_id = sup.id
       ${branchCond}
      ${whereSql}
      GROUP BY sup.id, sup.supplier_code, sup.supplier_name, sup.supplier_type, sup.phone, sup.gstin, sup.credit_limit, sup.credit_days, sup.status, sg.group_name
      ${havingSql}
    )
  `;

  const [summaryRes, rowsRes] = await Promise.all([
    client.query(
      `${baseCte}
       SELECT
         COUNT(*)::INT AS total_suppliers,
         COALESCE(SUM(total_credits), 0)::NUMERIC(18,2) AS total_billed,
         COALESCE(SUM(total_debits), 0)::NUMERIC(18,2) AS total_settled,
         COALESCE(SUM(balance_payable), 0)::NUMERIC(18,2) AS total_payable
       FROM balances`,
      vals
    ),
    client.query(
      `${baseCte}
       SELECT * FROM balances
       ORDER BY balance_payable DESC, supplier_name ASC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...vals, filters.limit, filters.offset]
    ),
  ]);

  const summary = summaryRes.rows[0] || {};
  return { rows: rowsRes.rows, total: Number(summary.total_suppliers || 0), summary };
};

export const fetchSupplierStatementsReport = async (filters = {}, db = null) => {
  const client = db || getPool();

  if (filters.supplier_id) {
    const supConds = [`id = $1`];
    const supVals = [filters.supplier_id];
    if (filters.company_id !== undefined && filters.company_id !== null) {
      supConds.push(`company_id = $2`);
      supVals.push(filters.company_id);
    }

    const supRes = await client.query(
      `SELECT id, company_id, supplier_code, supplier_name, gstin, phone, email, credit_limit, credit_days
       FROM suppliers WHERE ${supConds.join(' AND ')} LIMIT 1`,
      supVals
    );
    const supplier = supRes.rows[0] || null;
    if (!supplier) return { supplier: null, opening_balance: 0, entries: [], total: 0 };

    const openRes = await client.query(
      `SELECT COALESCE(SUM(credit_amount - debit_amount), 0)::NUMERIC(18,2) AS opening_balance
       FROM supplier_transactions
       WHERE company_id = $1
         AND supplier_id = $2
         AND ($3::DATE IS NOT NULL AND transaction_date < $3::DATE)`,
      [supplier.company_id, supplier.id, filters.from_date]
    );
    const openingBalance = Number(openRes.rows[0]?.opening_balance || 0);

    const txConds = [`company_id = $1`, `supplier_id = $2`];
    const txVals = [supplier.company_id, supplier.id];
    let idx = 3;

    if (filters.branch_id) {
      txConds.push(`branch_id = $${idx++}`);
      txVals.push(filters.branch_id);
    }
    if (filters.transaction_type) {
      txConds.push(`transaction_type = $${idx++}`);
      txVals.push(filters.transaction_type);
    }
    if (filters.from_date) {
      txConds.push(`transaction_date >= $${idx++}::DATE`);
      txVals.push(filters.from_date);
    }
    if (filters.to_date) {
      txConds.push(`transaction_date <= $${idx++}::DATE`);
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
          ($${idx}::NUMERIC(18,2) + SUM(credit_amount - debit_amount) OVER (ORDER BY transaction_date ASC, id ASC))::NUMERIC(18,2) AS running_balance
        FROM supplier_transactions
        WHERE ${txConds.join(' AND ')}
        ORDER BY transaction_date ASC, id ASC
      `,
      [...txVals, openingBalance]
    );

    return {
      supplier,
      opening_balance: openingBalance,
      entries: entriesRes.rows,
      total: entriesRes.rows.length,
    };
  }

  const conds = [];
  const vals = [];
  let idx = 1;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conds.push(`st.company_id = $${idx++}`);
    vals.push(filters.company_id);
  }
  if (filters.branch_id) {
    conds.push(`st.branch_id = $${idx++}`);
    vals.push(filters.branch_id);
  }
  if (filters.from_date) {
    conds.push(`st.transaction_date >= $${idx++}::DATE`);
    vals.push(filters.from_date);
  }
  if (filters.to_date) {
    conds.push(`st.transaction_date <= $${idx++}::DATE`);
    vals.push(filters.to_date);
  }
  if (filters.search) {
    conds.push(`(sup.supplier_name ILIKE $${idx} OR sup.supplier_code ILIKE $${idx} OR st.transaction_no ILIKE $${idx})`);
    vals.push(`%${filters.search}%`);
    idx++;
  }

  const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const [countRes, rowsRes] = await Promise.all([
    client.query(
      `SELECT COUNT(*)::INT AS total,
              COALESCE(SUM(st.credit_amount), 0)::NUMERIC(18,2) AS total_credits,
              COALESCE(SUM(st.debit_amount), 0)::NUMERIC(18,2) AS total_debits
       FROM supplier_transactions st
       JOIN suppliers sup ON sup.company_id = st.company_id AND sup.id = st.supplier_id
       ${whereSql}`,
      vals
    ),
    client.query(
      `SELECT st.*, sup.supplier_code, sup.supplier_name
       FROM supplier_transactions st
       JOIN suppliers sup ON sup.company_id = st.company_id AND sup.id = st.supplier_id
       ${whereSql}
       ORDER BY st.transaction_date DESC, st.id DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...vals, filters.limit, filters.offset]
    ),
  ]);

  const s = countRes.rows[0] || {};
  return {
    supplier: null,
    summary: s,
    entries: rowsRes.rows,
    total: Number(s.total || 0),
  };
};
