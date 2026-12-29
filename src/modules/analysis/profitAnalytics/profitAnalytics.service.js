import * as repo from './profitAnalytics.repository.js';
import {
  normalizeAnalysisFilter,
  roundMoney,
  roundQty,
  roundRate,
  computePercentage,
  formatDateOnly,
  buildMetricComparison,
} from '../shared/analysis.utils.js';

const formatMarginRow = (r, totalProfit, idMap) => {
  const rev = roundMoney(r.net_revenue);
  const cogs = roundMoney(r.cogs_amount);
  const gp = roundMoney(r.gross_profit);
  const disc = roundMoney(r.discount_amount);
  return {
    ...idMap(r),
    units_sold: r.units_sold !== undefined ? roundQty(r.units_sold) : undefined,
    discount_amount: r.discount_amount !== undefined ? disc : undefined,
    net_revenue: rev,
    cogs_amount: cogs,
    gross_profit: gp,
    margin_pct: computePercentage(gp, rev),
    markup_pct: cogs > 0 ? roundRate((gp / cogs) * 100) : 0,
    profit_share_pct: computePercentage(Math.max(0, gp), Math.max(0, totalProfit)),
  };
};

const buildKpiSummary = (k = {}) => {
  const currSalesTax = roundMoney(k.curr_sales_taxable);
  const currRetTax = roundMoney(k.curr_returns_taxable);
  const currNetRev = roundMoney(currSalesTax - currRetTax);
  const currNetCogs = roundMoney(
    Math.max(0, Number(k.curr_gross_cogs || 0) - Number(k.curr_returned_cogs || 0))
  );
  const currGp = roundMoney(currNetRev - currNetCogs);
  const currCharges = roundMoney(k.curr_direct_charges);
  const currNetProfit = roundMoney(currGp - currCharges);

  const prevNetRev = roundMoney(Number(k.prev_sales_taxable || 0) - Number(k.prev_returns_taxable || 0));
  const prevNetCogs = roundMoney(
    Math.max(0, Number(k.prev_gross_cogs || 0) - Number(k.prev_returned_cogs || 0))
  );
  const prevGp = roundMoney(prevNetRev - prevNetCogs);
  const prevNetProfit = roundMoney(prevGp - Number(k.prev_direct_charges || 0));
  const currDiscounts = roundMoney(k.curr_discounts);

  return {
    net_sales_revenue: buildMetricComparison(currNetRev, prevNetRev, roundMoney),
    net_cogs: buildMetricComparison(currNetCogs, prevNetCogs, roundMoney),
    gross_profit: buildMetricComparison(currGp, prevGp, roundMoney),
    net_profit: buildMetricComparison(currNetProfit, prevNetProfit, roundMoney),
    gross_sales_incl_tax: roundMoney(k.curr_gross_sales_incl_tax),
    discounts_given: currDiscounts,
    discount_erosion_pct: computePercentage(currDiscounts, currNetRev + currDiscounts),
    direct_operating_charges: currCharges,
    purchases_taxable_in_period: roundMoney(k.curr_purchases_taxable),
    gross_margin_pct: computePercentage(currGp, currNetRev),
    net_margin_pct: computePercentage(currNetProfit, currNetRev),
    markup_pct: currNetCogs > 0 ? roundRate((currGp / currNetCogs) * 100) : 0,
  };
};

const formatTrend = (rows = []) =>
  rows.map((r) => {
    const rev = roundMoney(r.net_revenue);
    const cogs = roundMoney(r.net_cogs);
    const gp = roundMoney(r.gross_profit);
    return {
      period_start: formatDateOnly(r.period_start),
      invoice_count: Number(r.invoice_count || 0),
      discount_amount: roundMoney(r.discount_amount),
      net_revenue: rev,
      cogs_amount: cogs,
      gross_profit: gp,
      margin_pct: computePercentage(gp, rev),
    };
  });

const formatDimensionProfits = (dim) => {
  const catTotalGp = (dim.categories || []).reduce((s, c) => s + Math.max(0, Number(c.gross_profit || 0)), 0);
  const brandTotalGp = (dim.brands || []).reduce((s, b) => s + Math.max(0, Number(b.gross_profit || 0)), 0);
  const branchTotalGp = (dim.branches || []).reduce((s, b) => s + Math.max(0, Number(b.gross_profit || 0)), 0);
  const prodTotalGp = (dim.topProducts || []).reduce((s, p) => s + Math.max(0, Number(p.gross_profit || 0)), 0);

  return {
    category_profitability: (dim.categories || []).map((c) =>
      formatMarginRow(c, catTotalGp, (row) => ({
        category_id: Number(row.category_id),
        category_code: row.category_code,
        category_name: row.category_name,
      }))
    ),
    brand_profitability: (dim.brands || []).map((b) =>
      formatMarginRow(b, brandTotalGp, (row) => ({
        brand_id: row.brand_id ? Number(row.brand_id) : null,
        brand_code: row.brand_code,
        brand_name: row.brand_name,
      }))
    ),
    branch_profitability: (dim.branches || []).map((b) =>
      formatMarginRow(b, branchTotalGp, (row) => ({
        branch_id: Number(row.branch_id),
        branch_code: row.branch_code,
        branch_name: row.branch_name,
        invoice_count: Number(row.invoice_count || 0),
      }))
    ),
    top_profit_products: (dim.topProducts || []).map((p) =>
      formatMarginRow(p, prodTotalGp, (row) => ({
        product_id: Number(row.product_id),
        product_code: row.product_code,
        product_name: row.product_name,
        category_name: row.category_name ?? null,
        brand_name: row.brand_name ?? null,
      }))
    ),
    lowest_margin_products: (dim.lowestMarginProducts || []).map((p) =>
      formatMarginRow(p, prodTotalGp, (row) => ({
        product_id: Number(row.product_id),
        product_code: row.product_code,
        product_name: row.product_name,
        category_name: row.category_name ?? null,
      }))
    ),
  };
};

export const getProfitAnalyticsOverview = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const [kpiRow, trendRows, dimData] = await Promise.all([
    repo.fetchProfitKpiComparison(filters),
    repo.fetchProfitTrends(filters),
    repo.fetchProfitByDimensions(filters),
  ]);

  return {
    period: {
      from_date: filters.from_date,
      to_date: filters.to_date,
      prev_from_date: filters.prev_from_date,
      prev_to_date: filters.prev_to_date,
      window_days: filters.window_days,
    },
    kpis: buildKpiSummary(kpiRow),
    profit_trend: formatTrend(trendRows),
    ...formatDimensionProfits(dimData),
  };
};

export const getProfitMarginsAnalytics = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const [kpiRow, dimData] = await Promise.all([
    repo.fetchProfitKpiComparison(filters),
    repo.fetchProfitByDimensions(filters),
  ]);

  return {
    period: { from_date: filters.from_date, to_date: filters.to_date },
    kpis: buildKpiSummary(kpiRow),
    ...formatDimensionProfits(dimData),
  };
};

export const getProfitTrendsAndBranchesAnalytics = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const [kpiRow, trendRows, dimData] = await Promise.all([
    repo.fetchProfitKpiComparison(filters),
    repo.fetchProfitTrends(filters),
    repo.fetchProfitByDimensions(filters),
  ]);
  const formatted = formatDimensionProfits(dimData);

  return {
    period: {
      from_date: filters.from_date,
      to_date: filters.to_date,
      granularity: filters.granularity || 'month',
    },
    kpis: buildKpiSummary(kpiRow),
    profit_trend: formatTrend(trendRows),
    branch_profitability: formatted.branch_profitability,
  };
};
