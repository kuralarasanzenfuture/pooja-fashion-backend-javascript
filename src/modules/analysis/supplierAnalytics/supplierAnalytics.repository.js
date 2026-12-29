import { getDatabasePool } from '../../../database/connection.js';
import {
  FINALIZED_PURCHASE_INVOICE_STATUSES,
  FINALIZED_PURCHASE_ORDER_STATUSES,
} from '../shared/analysis.types.js';
import { buildScopeSql } from '../shared/analysis.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const PI_STATUS_SQL = `(${FINALIZED_PURCHASE_INVOICE_STATUSES.map((s) => `'${s}'`).join(', ')})`;
const PO_STATUS_SQL = `(${FINALIZED_PURCHASE_ORDER_STATUSES.map((s) => `'${s}'`).join(', ')})`;

const addSupplierFilters = (filters, alias, idxStart, vals) => {
  const conds = [];
  let idx = idxStart;
  if (filters.supplier_group_id) {
    conds.push(`${alias}.supplier_group_id = $${idx++}`);
    vals.push(filters.supplier_group_id);
  }
  if (filters.supplier_id) {
    conds.push(`${alias}.id = $${idx++}`);
    vals.push(filters.supplier_id);
  }
  if (filters.search) {
    conds.push(`(${alias}.supplier_name ILIKE $${idx} OR ${alias}.supplier_code ILIKE $${idx} OR COALESCE(${alias}.gstin, '') ILIKE $${idx})`);
    vals.push(`%${filters.search}%`);
    idx++;
  }
  return {
    extraSql: conds.length ? `AND ${conds.join(' AND ')}` : '',
    nextIdx: idx,
  };
};

export const fetchSupplierKpisAndGroups = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: piScope, values: baseVals } = buildScopeSql('pi', filters, 3);
  const poScope = buildScopeSql('po', filters, 3).scopeSql;
  const prScope = buildScopeSql('pr', filters, 3).scopeSql;
  const grScope = buildScopeSql('gr', filters, 3).scopeSql;
  const dateParams = [filters.from_date, filters.to_date, ...baseVals];

  const supMasterVals = [];
  let sIdx = 1;
  const supMasterConds = [];
  if (filters.company_id !== null && filters.company_id !== undefined) {
    supMasterConds.push(`sup.company_id = $${sIdx++}`);
    supMasterVals.push(filters.company_id);
  }
  const supExtra = addSupplierFilters(filters, 'sup', sIdx, supMasterVals);
  const supWhere = supMasterConds.length || supExtra.extraSql
    ? `WHERE ${[...supMasterConds, supExtra.extraSql ? supExtra.extraSql.replace(/^AND /, '') : null].filter(Boolean).join(' AND ')}`
    : '';

  const stScope = buildScopeSql('st', filters, 1);

  const [masterRes, kpiRes, qualityRes, groupRes, payableRes] = await Promise.all([
    client.query(
      `
        SELECT
          COUNT(*)::INT AS total_suppliers,
          COUNT(*) FILTER (WHERE sup.status = 'active')::INT AS active_suppliers
        FROM suppliers sup
        ${supWhere}
      `,
      supMasterVals
    ),
    client.query(
      `
        SELECT
          (SELECT COUNT(*)::INT FROM purchase_orders po
            WHERE ${poScope} AND po.order_status IN ${PO_STATUS_SQL}
              AND po.order_date BETWEEN $1::DATE AND $2::DATE) AS po_count,
          (SELECT COALESCE(SUM(po.grand_total), 0)::NUMERIC(18,2) FROM purchase_orders po
            WHERE ${poScope} AND po.order_status IN ${PO_STATUS_SQL}
              AND po.order_date BETWEEN $1::DATE AND $2::DATE) AS po_amount,
          (SELECT COUNT(*)::INT FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND pi.invoice_date BETWEEN $1::DATE AND $2::DATE) AS invoice_count,
          (SELECT COUNT(DISTINCT pi.supplier_id)::INT FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND pi.invoice_date BETWEEN $1::DATE AND $2::DATE) AS active_buying_suppliers,
          (SELECT COALESCE(SUM(pi.grand_total), 0)::NUMERIC(18,2) FROM purchase_invoices pi
            WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
              AND pi.invoice_date BETWEEN $1::DATE AND $2::DATE) AS gross_purchases,
          (SELECT COALESCE(SUM(pr.grand_total), 0)::NUMERIC(18,2) FROM purchase_returns pr
            WHERE ${prScope} AND pr.status = 'posted'
              AND pr.return_date BETWEEN $1::DATE AND $2::DATE) AS returns_amount,
          (SELECT COUNT(*)::INT FROM purchase_returns pr
            WHERE ${prScope} AND pr.status = 'posted'
              AND pr.return_date BETWEEN $1::DATE AND $2::DATE) AS return_count
      `,
      dateParams
    ),
    client.query(
      `
        SELECT
          COUNT(DISTINCT gr.id)::INT AS grn_count,
          COALESCE(SUM(gri.received_quantity), 0)::NUMERIC(18,3) AS received_quantity,
          COALESCE(SUM(gri.accepted_quantity), 0)::NUMERIC(18,3) AS accepted_quantity,
          COALESCE(SUM(gri.rejected_quantity), 0)::NUMERIC(18,3) AS rejected_quantity,
          AVG(gr.receipt_date - po.order_date) FILTER (WHERE po.id IS NOT NULL)::NUMERIC(8,2) AS avg_lead_time_days,
          COUNT(DISTINCT gr.id) FILTER (
            WHERE po.expected_delivery_date IS NOT NULL AND gr.receipt_date <= po.expected_delivery_date
          )::INT AS on_time_deliveries,
          COUNT(DISTINCT gr.id) FILTER (WHERE po.expected_delivery_date IS NOT NULL)::INT AS trackable_deliveries
        FROM goods_receipts gr
        LEFT JOIN goods_receipt_items gri
          ON gri.company_id = gr.company_id AND gri.goods_receipt_id = gr.id
        LEFT JOIN purchase_orders po
          ON po.company_id = gr.company_id AND po.id = gr.purchase_order_id
        WHERE ${grScope}
          AND gr.status = 'posted'
          AND gr.receipt_date BETWEEN $1::DATE AND $2::DATE
      `,
      dateParams
    ),
    client.query(
      `
        SELECT
          sg.id AS supplier_group_id,
          COALESCE(sg.group_code, 'UNGROUPED') AS group_code,
          COALESCE(sg.group_name, 'Other Suppliers') AS group_name,
          COUNT(DISTINCT pi.supplier_id)::INT AS supplier_count,
          COUNT(pi.id)::INT AS invoice_count,
          COALESCE(SUM(pi.grand_total), 0)::NUMERIC(18,2) AS gross_purchases
        FROM purchase_invoices pi
        JOIN suppliers sup ON sup.company_id = pi.company_id AND sup.id = pi.supplier_id
        LEFT JOIN supplier_groups sg ON sg.company_id = sup.company_id AND sg.id = sup.supplier_group_id
        WHERE ${piScope}
          AND pi.status IN ${PI_STATUS_SQL}
          AND pi.invoice_date BETWEEN $1::DATE AND $2::DATE
        GROUP BY sg.id, sg.group_code, sg.group_name
        ORDER BY gross_purchases DESC
      `,
      dateParams
    ),
    client.query(
      `
        SELECT COALESCE(SUM(st.credit_amount - st.debit_amount), 0)::NUMERIC(18,2) AS total_payable
        FROM supplier_transactions st
        WHERE ${stScope.scopeSql}
      `,
      stScope.values
    ),
  ]);

  return {
    master: masterRes.rows[0] || {},
    kpis: kpiRes.rows[0] || {},
    quality: qualityRes.rows[0] || {},
    groups: groupRes.rows,
    payable: payableRes.rows[0] || {},
  };
};

export const fetchSupplierPerformanceScorecard = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: piScope, values: baseVals, nextIdx } = buildScopeSql('pi', filters, 3);
  const poScope = buildScopeSql('po', filters, 3).scopeSql;
  const prScope = buildScopeSql('pr', filters, 3).scopeSql;
  const grScope = buildScopeSql('gr', filters, 3).scopeSql;
  const stScope = buildScopeSql('st', filters, 3).scopeSql;

  const extraVals = [];
  let idx = nextIdx;
  const supConds = [];
  if (filters.company_id !== null && filters.company_id !== undefined) {
    supConds.push(`sup.company_id = $${idx++}`);
    extraVals.push(filters.company_id);
  }
  const supExtra = addSupplierFilters(filters, 'sup', idx, extraVals);
  idx = supExtra.nextIdx;

  const supWhere = supConds.length || supExtra.extraSql
    ? `WHERE ${[...supConds, supExtra.extraSql ? supExtra.extraSql.replace(/^AND /, '') : null].filter(Boolean).join(' AND ')}`
    : '';
  const allParams = [filters.from_date, filters.to_date, ...baseVals, ...extraVals];

  const res = await client.query(
    `
      WITH po_agg AS (
        SELECT
          po.supplier_id,
          COUNT(*)::INT AS po_count,
          COALESCE(SUM(po.grand_total), 0)::NUMERIC(18,2) AS po_amount
        FROM purchase_orders po
        WHERE ${poScope} AND po.order_status IN ${PO_STATUS_SQL}
          AND po.order_date BETWEEN $1::DATE AND $2::DATE
        GROUP BY po.supplier_id
      ),
      pi_agg AS (
        SELECT
          pi.supplier_id,
          COUNT(*)::INT AS invoice_count,
          COALESCE(SUM(pi.grand_total), 0)::NUMERIC(18,2) AS gross_purchases,
          MAX(pi.invoice_date) AS last_purchase_date
        FROM purchase_invoices pi
        WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
          AND pi.invoice_date BETWEEN $1::DATE AND $2::DATE
        GROUP BY pi.supplier_id
      ),
      pr_agg AS (
        SELECT
          pr.supplier_id,
          COUNT(*)::INT AS return_count,
          COALESCE(SUM(pr.grand_total), 0)::NUMERIC(18,2) AS returns_amount
        FROM purchase_returns pr
        WHERE ${prScope} AND pr.status = 'posted'
          AND pr.return_date BETWEEN $1::DATE AND $2::DATE
        GROUP BY pr.supplier_id
      ),
      gr_agg AS (
        SELECT
          gr.supplier_id,
          COUNT(DISTINCT gr.id)::INT AS grn_count,
          COALESCE(SUM(gri.received_quantity), 0)::NUMERIC(18,3) AS received_qty,
          COALESCE(SUM(gri.accepted_quantity), 0)::NUMERIC(18,3) AS accepted_qty,
          COALESCE(SUM(gri.rejected_quantity), 0)::NUMERIC(18,3) AS rejected_qty,
          AVG(gr.receipt_date - po.order_date) FILTER (WHERE po.id IS NOT NULL)::NUMERIC(8,2) AS avg_lead_time_days,
          COUNT(DISTINCT gr.id) FILTER (
            WHERE po.expected_delivery_date IS NOT NULL AND gr.receipt_date <= po.expected_delivery_date
          )::INT AS on_time_deliveries,
          COUNT(DISTINCT gr.id) FILTER (WHERE po.expected_delivery_date IS NOT NULL)::INT AS trackable_deliveries
        FROM goods_receipts gr
        LEFT JOIN goods_receipt_items gri
          ON gri.company_id = gr.company_id AND gri.goods_receipt_id = gr.id
        LEFT JOIN purchase_orders po
          ON po.company_id = gr.company_id AND po.id = gr.purchase_order_id
        WHERE ${grScope} AND gr.status = 'posted'
          AND gr.receipt_date BETWEEN $1::DATE AND $2::DATE
        GROUP BY gr.supplier_id
      ),
      st_bal AS (
        SELECT
          st.supplier_id,
          COALESCE(SUM(st.credit_amount - st.debit_amount), 0)::NUMERIC(18,2) AS balance_payable
        FROM supplier_transactions st
        WHERE ${stScope}
        GROUP BY st.supplier_id
      )
      SELECT
        sup.id AS supplier_id,
        sup.supplier_code,
        sup.supplier_name,
        sg.group_name,
        sup.credit_limit,
        sup.credit_days,
        COALESCE(poa.po_count, 0)::INT AS po_count,
        COALESCE(poa.po_amount, 0)::NUMERIC(18,2) AS po_amount,
        COALESCE(pia.invoice_count, 0)::INT AS invoice_count,
        COALESCE(pia.gross_purchases, 0)::NUMERIC(18,2) AS gross_purchases,
        COALESCE(pra.return_count, 0)::INT AS return_count,
        COALESCE(pra.returns_amount, 0)::NUMERIC(18,2) AS returns_amount,
        (COALESCE(pia.gross_purchases, 0) - COALESCE(pra.returns_amount, 0))::NUMERIC(18,2) AS net_purchases,
        COALESCE(gra.grn_count, 0)::INT AS grn_count,
        COALESCE(gra.received_qty, 0)::NUMERIC(18,3) AS received_qty,
        COALESCE(gra.accepted_qty, 0)::NUMERIC(18,3) AS accepted_qty,
        COALESCE(gra.rejected_qty, 0)::NUMERIC(18,3) AS rejected_qty,
        gra.avg_lead_time_days,
        COALESCE(gra.on_time_deliveries, 0)::INT AS on_time_deliveries,
        COALESCE(gra.trackable_deliveries, 0)::INT AS trackable_deliveries,
        COALESCE(sb.balance_payable, 0)::NUMERIC(18,2) AS balance_payable,
        pia.last_purchase_date
      FROM suppliers sup
      LEFT JOIN supplier_groups sg ON sg.company_id = sup.company_id AND sg.id = sup.supplier_group_id
      LEFT JOIN po_agg poa ON poa.supplier_id = sup.id
      LEFT JOIN pi_agg pia ON pia.supplier_id = sup.id
      LEFT JOIN pr_agg pra ON pra.supplier_id = sup.id
      LEFT JOIN gr_agg gra ON gra.supplier_id = sup.id
      LEFT JOIN st_bal sb ON sb.supplier_id = sup.id
      ${supWhere}
        AND (
          COALESCE(poa.po_count, 0) > 0
          OR COALESCE(pia.invoice_count, 0) > 0
          OR COALESCE(gra.grn_count, 0) > 0
          OR COALESCE(sb.balance_payable, 0) > 0
        )
      ORDER BY net_purchases DESC, balance_payable DESC
      LIMIT $${idx} OFFSET $${idx + 1}
    `,
    [...allParams, filters.limit, filters.offset]
  );

  return res.rows;
};

export const fetchSupplierSpendAndAging = async (filters = {}, db = null) => {
  const client = db || getPool();
  const { scopeSql: piScope, values: baseVals } = buildScopeSql('pi', filters, 3);
  const prScope = buildScopeSql('pr', filters, 3).scopeSql;
  const ppScope = buildScopeSql('pp', filters, 3).scopeSql;
  const trendParams = [filters.from_date, filters.to_date, ...baseVals];

  const agingScope = buildScopeSql('pi', filters, 2);
  const agingParams = [filters.timezone, ...agingScope.values];

  const [trendRes, agingRes] = await Promise.all([
    client.query(
      `
        WITH pi_m AS (
          SELECT
            TO_CHAR(DATE_TRUNC('month', pi.invoice_date), 'YYYY-MM') AS month_key,
            COUNT(*)::INT AS invoice_count,
            COALESCE(SUM(pi.grand_total), 0)::NUMERIC(18,2) AS gross_purchases
          FROM purchase_invoices pi
          WHERE ${piScope} AND pi.status IN ${PI_STATUS_SQL}
            AND pi.invoice_date BETWEEN $1::DATE AND $2::DATE
          GROUP BY 1
        ),
        pr_m AS (
          SELECT
            TO_CHAR(DATE_TRUNC('month', pr.return_date), 'YYYY-MM') AS month_key,
            COALESCE(SUM(pr.grand_total), 0)::NUMERIC(18,2) AS returns_amount
          FROM purchase_returns pr
          WHERE ${prScope} AND pr.status = 'posted'
            AND pr.return_date BETWEEN $1::DATE AND $2::DATE
          GROUP BY 1
        ),
        pp_m AS (
          SELECT
            TO_CHAR(DATE_TRUNC('month', pp.payment_date), 'YYYY-MM') AS month_key,
            COALESCE(SUM(pp.amount), 0)::NUMERIC(18,2) AS payments_disbursed
          FROM purchase_payments pp
          WHERE ${ppScope} AND pp.status = 'posted'
            AND pp.payment_date BETWEEN $1::DATE AND $2::DATE
          GROUP BY 1
        )
        SELECT
          COALESCE(pim.month_key, prm.month_key, ppm.month_key) AS month_key,
          COALESCE(pim.invoice_count, 0)::INT AS invoice_count,
          COALESCE(pim.gross_purchases, 0)::NUMERIC(18,2) AS gross_purchases,
          COALESCE(prm.returns_amount, 0)::NUMERIC(18,2) AS returns_amount,
          (COALESCE(pim.gross_purchases, 0) - COALESCE(prm.returns_amount, 0))::NUMERIC(18,2) AS net_purchases,
          COALESCE(ppm.payments_disbursed, 0)::NUMERIC(18,2) AS payments_disbursed
        FROM pi_m pim
        FULL OUTER JOIN pr_m prm ON pim.month_key = prm.month_key
        FULL OUTER JOIN pp_m ppm ON COALESCE(pim.month_key, prm.month_key) = ppm.month_key
        ORDER BY month_key ASC
      `,
      trendParams
    ),
    client.query(
      `
        WITH unpaid_invoices AS (
          SELECT
            pi.id,
            pi.grand_total AS outstanding_estimate,
            ((NOW() AT TIME ZONE $1)::DATE - COALESCE(pi.due_date, (pi.invoice_date + INTERVAL '30 days')::DATE))::INT AS overdue_days
          FROM purchase_invoices pi
          WHERE ${agingScope.scopeSql}
            AND pi.status IN ('posted', 'partially_paid')
        ),
        bucketed AS (
          SELECT
            CASE
              WHEN overdue_days <= 0 THEN 'CURRENT_NOT_DUE'
              WHEN overdue_days <= 30 THEN '1_30_DAYS'
              WHEN overdue_days <= 60 THEN '31_60_DAYS'
              WHEN overdue_days <= 90 THEN '61_90_DAYS'
              ELSE '90_PLUS_DAYS'
            END AS aging_bucket,
            outstanding_estimate
          FROM unpaid_invoices
        )
        SELECT
          aging_bucket,
          COUNT(*)::INT AS invoice_count,
          COALESCE(SUM(outstanding_estimate), 0)::NUMERIC(18,2) AS billed_value
        FROM bucketed
        GROUP BY aging_bucket
      `,
      agingParams
    ),
  ]);

  return {
    monthlySpend: trendRes.rows,
    payablesAging: agingRes.rows,
  };
};
