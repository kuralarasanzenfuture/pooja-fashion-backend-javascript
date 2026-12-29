import * as repo from './customerAnalytics.repository.js';
import {
  normalizeAnalysisFilter,
  roundMoney,
  computePercentage,
  formatDateOnly,
} from '../shared/analysis.utils.js';

const mapSegmentedCustomer = (c) => {
  const limit = roundMoney(c.credit_limit);
  const due = roundMoney(c.balance_due);
  const orders = Number(c.lifetime_orders || 0);
  const spend = roundMoney(c.lifetime_spend);
  return {
    customer_id: Number(c.customer_id),
    customer_code: c.customer_code,
    display_name: c.display_name,
    customer_type: c.customer_type,
    phone: c.phone ?? null,
    group_name: c.group_name ?? null,
    segment: c.segment,
    lifetime_orders: orders,
    lifetime_spend: spend,
    average_order_value: orders > 0 ? roundMoney(spend / orders) : 0,
    period_orders: Number(c.period_orders || 0),
    period_spend: roundMoney(c.period_spend),
    credit_limit: limit,
    balance_due: due,
    credit_utilization_pct: limit > 0 ? computePercentage(due, limit) : 0,
    over_credit_limit: limit > 0 && due > limit,
    last_purchase_date: formatDateOnly(c.last_purchase_date),
    days_since_last_order:
      c.days_since_last_order !== null && c.days_since_last_order !== undefined
        ? Number(c.days_since_last_order)
        : null,
  };
};

const formatSegmentsSummary = (segments = []) => {
  const totalSpend = segments.reduce((s, x) => s + Number(x.lifetime_spend || 0), 0);
  return segments.map((s) => ({
    segment: s.segment,
    customer_count: Number(s.customer_count || 0),
    lifetime_orders: Number(s.lifetime_orders || 0),
    lifetime_spend: roundMoney(s.lifetime_spend),
    period_spend: roundMoney(s.period_spend),
    balance_due: roundMoney(s.balance_due),
    spend_share_pct: computePercentage(s.lifetime_spend, totalSpend),
  }));
};

export const getCustomerAnalyticsOverview = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const [kpiData, segData] = await Promise.all([
    repo.fetchCustomerKpisAndMix(filters),
    repo.fetchCustomerSegmentsAndTop(filters),
  ]);

  const { masterSummary, salesMix, groupMix, monthlyTrend, receivableSummary } = kpiData;
  const regSales = roundMoney(salesMix.registered_sales_amount);
  const walkinSales = roundMoney(salesMix.walkin_sales_amount);
  const totalSales = roundMoney(regSales + walkinSales);
  const buyingCustomers = Number(salesMix.buying_registered_customers || 0);
  const repeatCustomers = Number(salesMix.repeat_customers || 0);
  const totalReceivable = roundMoney(receivableSummary.total_receivable);
  const totalCreditLimit = roundMoney(masterSummary.total_credit_limit);

  return {
    period: { from_date: filters.from_date, to_date: filters.to_date, window_days: filters.window_days },
    kpis: {
      total_customers: Number(masterSummary.total_customers || 0),
      active_customers: Number(masterSummary.active_customers || 0),
      individual_customers: Number(masterSummary.individual_customers || 0),
      business_customers: Number(masterSummary.business_customers || 0),
      buying_registered_customers: buyingCustomers,
      repeat_customers: repeatCustomers,
      one_time_customers: Number(salesMix.one_time_customers || 0),
      repeat_purchase_rate_pct: computePercentage(repeatCustomers, buyingCustomers),
      registered_sales_amount: regSales,
      walkin_sales_amount: walkinSales,
      registered_share_pct: computePercentage(regSales, totalSales),
      total_receivable: totalReceivable,
      credit_utilization_pct: totalCreditLimit > 0 ? computePercentage(totalReceivable, totalCreditLimit) : 0,
    },
    segments: formatSegmentsSummary(segData.segments),
    group_mix: groupMix.map((g) => ({
      customer_group_id: g.customer_group_id ? Number(g.customer_group_id) : null,
      group_code: g.group_code,
      group_name: g.group_name,
      active_buyer_count: Number(g.active_buyer_count || 0),
      invoice_count: Number(g.invoice_count || 0),
      gross_sales: roundMoney(g.gross_sales),
      share_percentage: computePercentage(g.gross_sales, totalSales),
    })),
    monthly_acquisition: monthlyTrend.map((m) => ({
      month_key: m.month_key,
      new_customers: Number(m.new_customers || 0),
      active_buyers: Number(m.active_buyers || 0),
      registered_revenue: roundMoney(m.registered_revenue),
      walkin_revenue: roundMoney(m.walkin_revenue),
    })),
    top_customers: segData.topCustomers.map(mapSegmentedCustomer),
  };
};

export const getCustomerSegmentsAnalytics = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const [kpiData, segData] = await Promise.all([
    repo.fetchCustomerKpisAndMix(filters),
    repo.fetchCustomerSegmentsAndTop(filters),
  ]);
  const totalSales = kpiData.groupMix.reduce((s, g) => s + Number(g.gross_sales || 0), 0);

  return {
    period: { from_date: filters.from_date, to_date: filters.to_date },
    segments: formatSegmentsSummary(segData.segments),
    group_mix: kpiData.groupMix.map((g) => ({
      customer_group_id: g.customer_group_id ? Number(g.customer_group_id) : null,
      group_code: g.group_code,
      group_name: g.group_name,
      active_buyer_count: Number(g.active_buyer_count || 0),
      invoice_count: Number(g.invoice_count || 0),
      gross_sales: roundMoney(g.gross_sales),
      share_percentage: computePercentage(g.gross_sales, totalSales),
    })),
    customers: segData.topCustomers.map(mapSegmentedCustomer),
  };
};

export const getCustomerRetentionAndRiskAnalytics = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const [kpiData, segData] = await Promise.all([
    repo.fetchCustomerKpisAndMix(filters),
    repo.fetchCustomerSegmentsAndTop(filters),
  ]);

  const buyingCustomers = Number(kpiData.salesMix.buying_registered_customers || 0);
  const repeatCustomers = Number(kpiData.salesMix.repeat_customers || 0);
  const watchlist = segData.riskWatchlist.map(mapSegmentedCustomer);

  return {
    period: {
      from_date: filters.from_date,
      to_date: filters.to_date,
      inactive_threshold_days: Number(filters.inactive_days || 60),
    },
    retention_summary: {
      buying_registered_customers: buyingCustomers,
      repeat_customers: repeatCustomers,
      one_time_customers: Number(kpiData.salesMix.one_time_customers || 0),
      repeat_purchase_rate_pct: computePercentage(repeatCustomers, buyingCustomers),
      at_risk_count: watchlist.filter((c) => c.segment === 'AT_RISK').length,
      over_credit_limit_count: watchlist.filter((c) => c.over_credit_limit).length,
    },
    monthly_acquisition: kpiData.monthlyTrend.map((m) => ({
      month_key: m.month_key,
      new_customers: Number(m.new_customers || 0),
      active_buyers: Number(m.active_buyers || 0),
    })),
    watchlist,
  };
};
