import * as repo from './supplierAnalytics.repository.js';
import {
  normalizeAnalysisFilter,
  roundMoney,
  roundQty,
  roundRate,
  computePercentage,
  computeSupplierScore,
  formatDateOnly,
} from '../shared/analysis.utils.js';

const AGING_BUCKETS = ['CURRENT_NOT_DUE', '1_30_DAYS', '31_60_DAYS', '61_90_DAYS', '90_PLUS_DAYS'];

const formatScorecard = (rows = []) => {
  const totalNet = rows.reduce((s, r) => s + Math.max(0, Number(r.net_purchases || 0)), 0);

  return rows.map((r) => {
    const gross = roundMoney(r.gross_purchases);
    const returns = roundMoney(r.returns_amount);
    const net = roundMoney(r.net_purchases);
    const recQty = roundQty(r.received_qty);
    const accQty = roundQty(r.accepted_qty);
    const rejQty = roundQty(r.rejected_qty);
    const trackable = Number(r.trackable_deliveries || 0);
    const onTime = Number(r.on_time_deliveries || 0);

    const acceptanceRate = recQty > 0 ? computePercentage(accQty, recQty) : 100;
    const rejectionRate = recQty > 0 ? computePercentage(rejQty, recQty) : 0;
    const returnRate = gross > 0 ? computePercentage(returns, gross) : 0;
    const onTimeRate = trackable > 0 ? computePercentage(onTime, trackable) : 100;

    return {
      supplier_id: Number(r.supplier_id),
      supplier_code: r.supplier_code,
      supplier_name: r.supplier_name,
      group_name: r.group_name ?? null,
      po_count: Number(r.po_count || 0),
      po_amount: roundMoney(r.po_amount),
      invoice_count: Number(r.invoice_count || 0),
      gross_purchases: gross,
      return_count: Number(r.return_count || 0),
      returns_amount: returns,
      net_purchases: net,
      grn_count: Number(r.grn_count || 0),
      received_qty: recQty,
      accepted_qty: accQty,
      rejected_qty: rejQty,
      acceptance_rate_pct: acceptanceRate,
      rejection_rate_pct: rejectionRate,
      return_rate_pct: returnRate,
      avg_lead_time_days:
        r.avg_lead_time_days !== null && r.avg_lead_time_days !== undefined
          ? roundRate(r.avg_lead_time_days)
          : null,
      on_time_rate_pct: onTimeRate,
      vendor_score: computeSupplierScore({
        acceptanceRatePct: acceptanceRate,
        returnRatePct: returnRate,
        onTimeRatePct: onTimeRate,
      }),
      balance_payable: roundMoney(r.balance_payable),
      credit_limit: roundMoney(r.credit_limit),
      credit_days: Number(r.credit_days || 0),
      spend_share_pct: computePercentage(Math.max(0, net), totalNet),
      last_purchase_date: formatDateOnly(r.last_purchase_date),
    };
  });
};

const formatAgingBuckets = (rows = []) => {
  const map = new Map(rows.map((r) => [r.aging_bucket, r]));
  const totalVal = rows.reduce((s, r) => s + Number(r.billed_value || 0), 0);
  return AGING_BUCKETS.map((bucket) => {
    const row = map.get(bucket);
    const val = roundMoney(row?.billed_value);
    return {
      aging_bucket: bucket,
      invoice_count: Number(row?.invoice_count || 0),
      billed_value: val,
      share_percentage: computePercentage(val, totalVal),
    };
  });
};

export const getSupplierAnalyticsOverview = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const [kpiPack, scorecardRows, spendAging] = await Promise.all([
    repo.fetchSupplierKpisAndGroups(filters),
    repo.fetchSupplierPerformanceScorecard(filters),
    repo.fetchSupplierSpendAndAging(filters),
  ]);

  const { master, kpis, quality, groups, payable } = kpiPack;
  const grossPurchases = roundMoney(kpis.gross_purchases);
  const returnsAmt = roundMoney(kpis.returns_amount);
  const netPurchases = roundMoney(grossPurchases - returnsAmt);
  const recQty = roundQty(quality.received_quantity);
  const accQty = roundQty(quality.accepted_quantity);
  const rejQty = roundQty(quality.rejected_quantity);
  const trackable = Number(quality.trackable_deliveries || 0);
  const onTime = Number(quality.on_time_deliveries || 0);

  return {
    period: { from_date: filters.from_date, to_date: filters.to_date, window_days: filters.window_days },
    kpis: {
      total_suppliers: Number(master.total_suppliers || 0),
      active_suppliers: Number(master.active_suppliers || 0),
      active_buying_suppliers: Number(kpis.active_buying_suppliers || 0),
      po_count: Number(kpis.po_count || 0),
      po_amount: roundMoney(kpis.po_amount),
      invoice_count: Number(kpis.invoice_count || 0),
      gross_purchases: grossPurchases,
      returns_amount: returnsAmt,
      net_purchases: netPurchases,
      return_rate_pct: computePercentage(returnsAmt, grossPurchases),
      grn_count: Number(quality.grn_count || 0),
      acceptance_rate_pct: recQty > 0 ? computePercentage(accQty, recQty) : 100,
      rejection_rate_pct: recQty > 0 ? computePercentage(rejQty, recQty) : 0,
      avg_lead_time_days:
        quality.avg_lead_time_days !== null && quality.avg_lead_time_days !== undefined
          ? roundRate(quality.avg_lead_time_days)
          : null,
      on_time_delivery_rate_pct: trackable > 0 ? computePercentage(onTime, trackable) : 100,
      total_payable: roundMoney(payable.total_payable),
    },
    supplier_scorecard: formatScorecard(scorecardRows),
    group_distribution: groups.map((g) => ({
      supplier_group_id: g.supplier_group_id ? Number(g.supplier_group_id) : null,
      group_code: g.group_code,
      group_name: g.group_name,
      supplier_count: Number(g.supplier_count || 0),
      invoice_count: Number(g.invoice_count || 0),
      gross_purchases: roundMoney(g.gross_purchases),
      share_percentage: computePercentage(g.gross_purchases, grossPurchases),
    })),
    monthly_spend_trend: spendAging.monthlySpend.map((m) => ({
      month_key: m.month_key,
      invoice_count: Number(m.invoice_count || 0),
      gross_purchases: roundMoney(m.gross_purchases),
      returns_amount: roundMoney(m.returns_amount),
      net_purchases: roundMoney(m.net_purchases),
      payments_disbursed: roundMoney(m.payments_disbursed),
    })),
    payables_aging: formatAgingBuckets(spendAging.payablesAging),
  };
};

export const getSupplierPerformanceAnalytics = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const rows = await repo.fetchSupplierPerformanceScorecard(filters);
  const scorecard = formatScorecard(rows);
  const avgScore = scorecard.length
    ? roundRate(scorecard.reduce((s, x) => s + x.vendor_score, 0) / scorecard.length)
    : 0;

  return {
    period: { from_date: filters.from_date, to_date: filters.to_date },
    summary: {
      evaluated_suppliers: scorecard.length,
      average_vendor_score: avgScore,
      total_net_purchases: roundMoney(scorecard.reduce((s, x) => s + x.net_purchases, 0)),
      total_balance_payable: roundMoney(scorecard.reduce((s, x) => s + x.balance_payable, 0)),
    },
    scorecard,
  };
};

export const getSupplierSpendAndPayablesAnalytics = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const [kpiPack, spendAging] = await Promise.all([
    repo.fetchSupplierKpisAndGroups(filters),
    repo.fetchSupplierSpendAndAging(filters),
  ]);
  const grossPurchases = roundMoney(kpiPack.kpis.gross_purchases);

  return {
    period: { from_date: filters.from_date, to_date: filters.to_date },
    summary: {
      gross_purchases: grossPurchases,
      returns_amount: roundMoney(kpiPack.kpis.returns_amount),
      total_payable: roundMoney(kpiPack.payable.total_payable),
    },
    group_distribution: kpiPack.groups.map((g) => ({
      supplier_group_id: g.supplier_group_id ? Number(g.supplier_group_id) : null,
      group_code: g.group_code,
      group_name: g.group_name,
      supplier_count: Number(g.supplier_count || 0),
      invoice_count: Number(g.invoice_count || 0),
      gross_purchases: roundMoney(g.gross_purchases),
      share_percentage: computePercentage(g.gross_purchases, grossPurchases),
    })),
    monthly_spend_trend: spendAging.monthlySpend.map((m) => ({
      month_key: m.month_key,
      invoice_count: Number(m.invoice_count || 0),
      gross_purchases: roundMoney(m.gross_purchases),
      returns_amount: roundMoney(m.returns_amount),
      net_purchases: roundMoney(m.net_purchases),
      payments_disbursed: roundMoney(m.payments_disbursed),
    })),
    payables_aging: formatAgingBuckets(spendAging.payablesAging),
  };
};
