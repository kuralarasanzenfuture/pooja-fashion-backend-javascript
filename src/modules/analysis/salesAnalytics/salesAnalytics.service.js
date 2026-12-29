import * as repo from './salesAnalytics.repository.js';
import {
  normalizeAnalysisFilter,
  roundMoney,
  roundQty,
  roundRate,
  computePercentage,
  formatDateOnly,
  buildMetricComparison,
} from '../shared/analysis.utils.js';

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const mapKpiComparison = (k = {}) => {
  const currGross = roundMoney(k.curr_gross_sales);
  const currReturns = roundMoney(k.curr_returns_amount);
  const currNet = roundMoney(currGross - currReturns);
  const currInvoices = Number(k.curr_invoices || 0);
  const currUnits = roundQty(k.curr_units);
  const currDiscount = roundMoney(k.curr_discount);
  const currSubtotal = roundMoney(k.curr_subtotal);

  const prevGross = roundMoney(k.prev_gross_sales);
  const prevReturns = roundMoney(k.prev_returns_amount);
  const prevNet = roundMoney(prevGross - prevReturns);
  const prevInvoices = Number(k.prev_invoices || 0);
  const prevUnits = roundQty(k.prev_units);

  const currAov = currInvoices > 0 ? roundMoney(currGross / currInvoices) : 0;
  const prevAov = prevInvoices > 0 ? roundMoney(prevGross / prevInvoices) : 0;

  return {
    net_sales: buildMetricComparison(currNet, prevNet, roundMoney),
    gross_sales: buildMetricComparison(currGross, prevGross, roundMoney),
    returns_amount: buildMetricComparison(currReturns, prevReturns, roundMoney),
    invoice_count: buildMetricComparison(currInvoices, prevInvoices, Number),
    units_sold: buildMetricComparison(currUnits, prevUnits, roundQty),
    average_order_value: buildMetricComparison(currAov, prevAov, roundMoney),
    pos_invoices: Number(k.curr_pos_invoices || 0),
    tax_invoices: Number(k.curr_tax_invoices || 0),
    return_count: Number(k.curr_return_count || 0),
    items_per_bill: currInvoices > 0 ? roundRate(currUnits / currInvoices) : 0,
    discount_amount: currDiscount,
    discount_rate_pct: computePercentage(currDiscount, currSubtotal),
    return_rate_pct: computePercentage(currReturns, currGross),
    collection_rate_pct: computePercentage(k.curr_paid, currGross),
    due_amount: roundMoney(k.curr_due),
  };
};

const formatTrendRows = (rows = []) =>
  rows.map((r) => {
    const inv = Number(r.invoice_count || 0);
    const gross = roundMoney(r.gross_sales);
    const ret = roundMoney(r.returns_amount);
    return {
      period_start: formatDateOnly(r.period_start),
      invoice_count: inv,
      units_sold: roundQty(r.units_sold),
      discount_amount: roundMoney(r.discount_amount),
      gross_sales: gross,
      returns_amount: ret,
      net_sales: roundMoney(r.net_sales),
      average_bill_value: inv > 0 ? roundMoney(gross / inv) : 0,
    };
  });

const formatHourlyAndWeekday = ({ hourly = [], weekday = [] }) => {
  const hourMap = new Map(hourly.map((h) => [Number(h.hour_of_day), h]));
  const hourlySeries = Array.from({ length: 24 }, (_, hr) => {
    const row = hourMap.get(hr);
    return {
      hour_of_day: hr,
      hour_label: `${String(hr).padStart(2, '0')}:00`,
      invoice_count: Number(row?.invoice_count || 0),
      gross_sales: roundMoney(row?.gross_sales),
    };
  });

  const dowMap = new Map(weekday.map((d) => [Number(d.day_of_week), d]));
  const weekdaySeries = WEEKDAY_NAMES.map((label, idx) => {
    const row = dowMap.get(idx);
    return {
      day_of_week: idx,
      day_label: label,
      invoice_count: Number(row?.invoice_count || 0),
      gross_sales: roundMoney(row?.gross_sales),
    };
  });

  const peakHour = hourlySeries.reduce(
    (best, cur) => (cur.gross_sales > best.gross_sales ? cur : best),
    hourlySeries[0]
  );
  const peakWeekday = weekdaySeries.reduce(
    (best, cur) => (cur.gross_sales > best.gross_sales ? cur : best),
    weekdaySeries[0]
  );

  return {
    peak_hour: peakHour,
    peak_weekday: peakWeekday,
    hourly: hourlySeries,
    weekdays: weekdaySeries,
  };
};

const formatChannelsBranchesPayments = ({
  channels = [],
  branches = [],
  registers = [],
  payments = [],
}) => {
  const channelTotal = channels.reduce((s, c) => s + Number(c.gross_sales || 0), 0);
  const branchTotal = branches.reduce((s, b) => s + Number(b.gross_sales || 0), 0);
  const paymentTotal = payments.reduce((s, p) => s + Number(p.collected_amount || 0), 0);

  return {
    channels: channels.map((c) => ({
      channel: c.channel,
      invoice_count: Number(c.invoice_count || 0),
      units_sold: roundQty(c.units_sold),
      gross_sales: roundMoney(c.gross_sales),
      share_percentage: computePercentage(c.gross_sales, channelTotal),
    })),
    branches: branches.map((b) => {
      const inv = Number(b.invoice_count || 0);
      const gross = roundMoney(b.gross_sales);
      return {
        branch_id: Number(b.branch_id),
        branch_code: b.branch_code,
        branch_name: b.branch_name,
        invoice_count: inv,
        units_sold: roundQty(b.units_sold),
        gross_sales: gross,
        average_bill_value: inv > 0 ? roundMoney(gross / inv) : 0,
        share_percentage: computePercentage(gross, branchTotal),
      };
    }),
    registers: registers.map((r) => ({
      pos_register_id: Number(r.pos_register_id),
      register_code: r.register_code,
      register_name: r.register_name,
      invoice_count: Number(r.invoice_count || 0),
      gross_sales: roundMoney(r.gross_sales),
    })),
    payment_mix: payments.map((p) => ({
      payment_method_id: Number(p.payment_method_id),
      method_code: p.method_code,
      method_name: p.method_name,
      method_type: p.method_type,
      transaction_count: Number(p.transaction_count || 0),
      collected_amount: roundMoney(p.collected_amount),
      share_percentage: computePercentage(p.collected_amount, paymentTotal),
    })),
  };
};

export const getSalesAnalyticsOverview = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const [kpiRow, trendRows, timingData, channelData] = await Promise.all([
    repo.fetchSalesKpiComparison(filters),
    repo.fetchSalesTrendSeries(filters),
    repo.fetchSalesPeakHoursAndWeekdays(filters),
    repo.fetchSalesChannelsAndBranches(filters),
  ]);

  return {
    period: {
      from_date: filters.from_date,
      to_date: filters.to_date,
      prev_from_date: filters.prev_from_date,
      prev_to_date: filters.prev_to_date,
      window_days: filters.window_days,
      granularity: filters.granularity || 'day',
    },
    kpis: mapKpiComparison(kpiRow),
    trends: formatTrendRows(trendRows),
    ...formatHourlyAndWeekday(timingData),
    ...formatChannelsBranchesPayments(channelData),
  };
};

export const getSalesTrendsAnalytics = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const [kpiRow, trendRows] = await Promise.all([
    repo.fetchSalesKpiComparison(filters),
    repo.fetchSalesTrendSeries(filters),
  ]);

  return {
    period: {
      from_date: filters.from_date,
      to_date: filters.to_date,
      prev_from_date: filters.prev_from_date,
      prev_to_date: filters.prev_to_date,
      window_days: filters.window_days,
      granularity: filters.granularity || 'day',
    },
    kpis: mapKpiComparison(kpiRow),
    trends: formatTrendRows(trendRows),
  };
};

export const getSalesPeakHoursAnalytics = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const timingData = await repo.fetchSalesPeakHoursAndWeekdays(filters);
  return {
    period: { from_date: filters.from_date, to_date: filters.to_date },
    ...formatHourlyAndWeekday(timingData),
  };
};

export const getSalesChannelsAnalytics = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const channelData = await repo.fetchSalesChannelsAndBranches(filters);
  return {
    period: { from_date: filters.from_date, to_date: filters.to_date },
    ...formatChannelsBranchesPayments(channelData),
  };
};
