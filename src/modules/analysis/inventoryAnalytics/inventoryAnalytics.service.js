import * as repo from './inventoryAnalytics.repository.js';
import {
  normalizeAnalysisFilter,
  roundMoney,
  roundQty,
  roundRate,
  computePercentage,
} from '../shared/analysis.utils.js';

const HEALTH_BUCKET_ORDER = ['out_of_stock', 'critical', 'low_stock', 'healthy', 'overstocked'];
const AGING_BUCKET_ORDER = ['0_30_DAYS', '31_60_DAYS', '61_90_DAYS', '90_PLUS_DAYS'];

const formatHealthBuckets = (rows = []) => {
  const map = new Map(rows.map((r) => [r.health_bucket, r]));
  return HEALTH_BUCKET_ORDER.map((bucket) => {
    const row = map.get(bucket);
    return {
      health_bucket: bucket,
      variant_count: Number(row?.variant_count || 0),
      quantity: roundQty(row?.quantity),
      stock_value: roundMoney(row?.stock_value),
    };
  });
};

const formatAgingBuckets = (rows = []) => {
  const totalValue = rows.reduce((s, r) => s + Number(r.cost_value || 0), 0);
  const map = new Map(rows.map((r) => [r.aging_bucket, r]));
  return AGING_BUCKET_ORDER.map((bucket) => {
    const row = map.get(bucket);
    const val = roundMoney(row?.cost_value);
    return {
      aging_bucket: bucket,
      balance_rows: Number(row?.balance_rows || 0),
      quantity_on_hand: roundQty(row?.quantity_on_hand),
      cost_value: val,
      share_percentage: computePercentage(val, totalValue),
    };
  });
};

const formatLocations = (rows = []) => {
  const totalValue = rows.reduce((s, r) => s + Number(r.cost_value || 0), 0);
  return rows.map((l) => {
    const val = roundMoney(l.cost_value);
    return {
      stock_location_id: Number(l.stock_location_id),
      location_code: l.location_code,
      location_name: l.location_name,
      location_type: l.location_type,
      branch_id: Number(l.branch_id),
      branch_name: l.branch_name,
      variant_count: Number(l.variant_count || 0),
      quantity_on_hand: roundQty(l.quantity_on_hand),
      quantity_reserved: roundQty(l.quantity_reserved),
      available_quantity: roundQty(l.available_quantity),
      cost_value: val,
      share_percentage: computePercentage(val, totalValue),
    };
  });
};

const formatTurnoverItems = (rows = [], windowDays = 30) => {
  const annualFactor = 365 / Math.max(1, windowDays);
  return rows.map((r) => {
    const soldQty = roundQty(r.units_sold);
    const onHand = roundQty(r.on_hand_qty);
    const cogs = roundMoney(r.cogs_amount);
    const stockVal = roundMoney(r.stock_cost_value);
    const dailyVelocity = roundQty(soldQty / Math.max(1, windowDays));
    const sellThroughPct = computePercentage(soldQty, soldQty + onHand);
    const annualizedTurnover = stockVal > 0 ? roundRate((cogs * annualFactor) / stockVal) : 0;

    return {
      product_id: Number(r.product_id),
      product_code: r.product_code,
      product_name: r.product_name,
      category_name: r.category_name ?? null,
      brand_name: r.brand_name ?? null,
      units_sold: soldQty,
      on_hand_qty: onHand,
      available_qty: roundQty(r.available_qty),
      stock_cost_value: stockVal,
      cogs_amount: cogs,
      sales_revenue: roundMoney(r.sales_revenue),
      sell_through_pct: sellThroughPct,
      annualized_turnover_ratio: annualizedTurnover,
      daily_velocity: dailyVelocity,
      days_of_cover: dailyVelocity > 0 ? Math.round(onHand / dailyVelocity) : null,
    };
  });
};

export const getInventoryAnalyticsOverview = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const [{ stockSummary, healthBuckets, cogsSummary, deadSummary, categoryAllocation }, agingLoc] =
    await Promise.all([
      repo.fetchInventoryKpisAndHealth(filters),
      repo.fetchInventoryAgingAndLocations(filters),
    ]);

  const costValue = roundMoney(stockSummary.total_cost_value);
  const retailValue = roundMoney(stockSummary.total_retail_value);
  const periodCogs = roundMoney(cogsSummary.period_cogs);
  const annualFactor = 365 / Math.max(1, filters.window_days);
  const annualizedTurnover = costValue > 0 ? roundRate((periodCogs * annualFactor) / costValue) : 0;
  const daysOnHand = annualizedTurnover > 0 ? Math.round(365 / annualizedTurnover) : null;
  const formattedHealth = formatHealthBuckets(healthBuckets);
  const oosCount = formattedHealth.find((h) => h.health_bucket === 'out_of_stock')?.variant_count || 0;
  const lowCount = formattedHealth
    .filter((h) => h.health_bucket === 'critical' || h.health_bucket === 'low_stock')
    .reduce((s, h) => s + h.variant_count, 0);

  return {
    period: { from_date: filters.from_date, to_date: filters.to_date, window_days: filters.window_days },
    kpis: {
      stocked_variants: Number(stockSummary.stocked_variants || 0),
      total_on_hand: roundQty(stockSummary.total_on_hand),
      total_reserved: roundQty(stockSummary.total_reserved),
      total_available: roundQty(stockSummary.total_available),
      stock_cost_value: costValue,
      stock_retail_value: retailValue,
      potential_margin: roundMoney(retailValue - costValue),
      period_cogs: periodCogs,
      period_units_sold: roundQty(cogsSummary.period_units_sold),
      annualized_turnover_ratio: annualizedTurnover,
      days_of_inventory_on_hand: daysOnHand,
      dead_variant_count: Number(deadSummary.dead_variant_count || 0),
      dead_stock_value: roundMoney(deadSummary.dead_stock_value),
      out_of_stock_variants: oosCount,
      low_stock_variants: lowCount,
    },
    stock_health: formattedHealth,
    stock_aging: formatAgingBuckets(agingLoc.agingBuckets),
    locations: formatLocations(agingLoc.locations),
    category_stock_value: categoryAllocation.map((c) => ({
      category_id: c.category_id ? Number(c.category_id) : null,
      category_code: c.category_code ?? 'UNCATEGORIZED',
      category_name: c.category_name ?? 'Uncategorized',
      variant_count: Number(c.variant_count || 0),
      quantity_on_hand: roundQty(c.quantity_on_hand),
      available_quantity: roundQty(c.available_quantity),
      cost_value: roundMoney(c.cost_value),
      share_percentage: computePercentage(c.cost_value, costValue),
    })),
  };
};

export const getInventoryTurnoverAnalytics = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const rows = await repo.fetchInventoryTurnoverItems(filters);
  const items = formatTurnoverItems(rows, filters.window_days);

  const totalCogs = roundMoney(items.reduce((s, i) => s + i.cogs_amount, 0));
  const totalStock = roundMoney(items.reduce((s, i) => s + i.stock_cost_value, 0));
  const avgTurnover =
    totalStock > 0
      ? roundRate((totalCogs * (365 / Math.max(1, filters.window_days))) / totalStock)
      : 0;

  return {
    period: { from_date: filters.from_date, to_date: filters.to_date, window_days: filters.window_days },
    summary: {
      item_count: items.length,
      total_cogs: totalCogs,
      total_stock_cost_value: totalStock,
      portfolio_turnover_ratio: avgTurnover,
    },
    items,
  };
};

export const getInventoryHealthAndAgingAnalytics = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const [{ healthBuckets }, agingLoc] = await Promise.all([
    repo.fetchInventoryKpisAndHealth(filters),
    repo.fetchInventoryAgingAndLocations(filters),
  ]);

  return {
    period: { from_date: filters.from_date, to_date: filters.to_date, window_days: filters.window_days },
    stock_health: formatHealthBuckets(healthBuckets),
    stock_aging: formatAgingBuckets(agingLoc.agingBuckets),
    locations: formatLocations(agingLoc.locations),
  };
};
