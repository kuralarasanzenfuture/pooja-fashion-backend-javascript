import * as repo from './productAnalytics.repository.js';
import {
  normalizeAnalysisFilter,
  roundMoney,
  roundQty,
  roundRate,
  computePercentage,
} from '../shared/analysis.utils.js';

const formatAbcItems = (rows = []) =>
  rows.map((r) => {
    const netRev = roundMoney(r.net_revenue);
    const totalPos = roundMoney(r.total_positive_revenue);
    const cumRev = roundMoney(r.cumulative_revenue);
    const taxable = roundMoney(r.taxable_revenue);
    const gp = roundMoney(r.gross_profit);
    return {
      product_id: Number(r.product_id),
      product_code: r.product_code,
      product_name: r.product_name,
      category_name: r.category_name ?? null,
      brand_name: r.brand_name ?? null,
      invoice_count: Number(r.invoice_count || 0),
      units_sold: roundQty(r.units_sold),
      returned_qty: roundQty(r.returned_qty),
      gross_amount: roundMoney(r.gross_amount),
      discount_amount: roundMoney(r.discount_amount),
      net_revenue: netRev,
      cogs_amount: roundMoney(r.cogs_amount),
      gross_profit: gp,
      margin_pct: computePercentage(gp, taxable),
      return_rate_pct: computePercentage(r.returned_qty, r.units_sold),
      revenue_share_pct: computePercentage(netRev, totalPos),
      cumulative_share_pct: computePercentage(cumRev, totalPos),
      abc_class: r.abc_class,
    };
  });

const formatAttributeData = (attr) => {
  const mapGroup = (rows = []) => {
    const total = rows.reduce((s, r) => s + Number(r.total_sales || 0), 0);
    return rows.map((r) => ({
      id: r.id ? Number(r.id) : null,
      code: r.code,
      name: r.name,
      product_count: Number(r.product_count || 0),
      units_sold: roundQty(r.units_sold),
      total_sales: roundMoney(r.total_sales),
      gross_profit: roundMoney(r.gross_profit),
      share_percentage: computePercentage(r.total_sales, total),
    }));
  };

  const colorTotal = (attr.colors || []).reduce((s, c) => s + Number(c.total_sales || 0), 0);
  const matTotal = (attr.materials || []).reduce((s, m) => s + Number(m.total_sales || 0), 0);

  return {
    categories: mapGroup(attr.categories),
    brands: mapGroup(attr.brands),
    colors: (attr.colors || []).map((c) => ({
      color_id: c.color_id ? Number(c.color_id) : null,
      color_code: c.color_code,
      color_name: c.color_name,
      hex_code: c.hex_code ?? null,
      units_sold: roundQty(c.units_sold),
      total_sales: roundMoney(c.total_sales),
      share_percentage: computePercentage(c.total_sales, colorTotal),
    })),
    materials: (attr.materials || []).map((m) => ({
      material_id: m.material_id ? Number(m.material_id) : null,
      material_code: m.material_code,
      material_name: m.material_name,
      units_sold: roundQty(m.units_sold),
      total_sales: roundMoney(m.total_sales),
      share_percentage: computePercentage(m.total_sales, matTotal),
    })),
  };
};

export const getProductAnalyticsOverview = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const [{ catalog, performance }, abcData, attrData, returnDiscountData] = await Promise.all([
    repo.fetchProductCatalogKpis(filters),
    repo.fetchProductAbcClassification(filters),
    repo.fetchProductAttributeBreakdown(filters),
    repo.fetchProductReturnsAndDiscountImpact(filters),
  ]);

  const netSales = roundMoney(performance.net_sales_revenue);
  const cogs = roundMoney(performance.cogs_amount);
  const gp = roundMoney(netSales - cogs);
  const formattedAttr = formatAttributeData(attrData);

  return {
    period: { from_date: filters.from_date, to_date: filters.to_date, window_days: filters.window_days },
    kpis: {
      active_products: Number(catalog.active_products || 0),
      active_variants: Number(catalog.active_variants || 0),
      active_skus: Number(catalog.active_skus || 0),
      products_sold_count: Number(performance.products_sold_count || 0),
      units_sold: roundQty(performance.units_sold),
      returned_units: roundQty(performance.returned_units),
      gross_margin_pct: computePercentage(gp, netSales),
      average_discount_rate_pct: computePercentage(performance.discount_amount, performance.gross_amount),
      return_rate_pct: computePercentage(performance.returned_units, performance.units_sold),
      top_category: formattedAttr.categories[0]?.name || null,
      top_brand: formattedAttr.brands[0]?.name || null,
    },
    abc_summary: abcData.tiers.map((t) => ({
      abc_class: t.abc_class,
      product_count: Number(t.product_count || 0),
      units_sold: roundQty(t.units_sold),
      net_revenue: roundMoney(t.net_revenue),
      gross_profit: roundMoney(t.gross_profit),
    })),
    top_performers: formatAbcItems(abcData.rows),
    attributes: formattedAttr,
    return_hotspots: returnDiscountData.hotspots.map((h) => ({
      product_id: Number(h.product_id),
      product_code: h.product_code,
      product_name: h.product_name,
      units_sold: roundQty(h.units_sold),
      returned_qty: roundQty(h.returned_qty),
      returned_amount: roundMoney(h.returned_amount),
      return_rate_pct: roundRate(h.return_rate_pct),
    })),
  };
};

export const getProductAbcAnalytics = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const abcData = await repo.fetchProductAbcClassification(filters);
  return {
    period: { from_date: filters.from_date, to_date: filters.to_date },
    abc_summary: abcData.tiers.map((t) => ({
      abc_class: t.abc_class,
      product_count: Number(t.product_count || 0),
      units_sold: roundQty(t.units_sold),
      net_revenue: roundMoney(t.net_revenue),
      gross_profit: roundMoney(t.gross_profit),
    })),
    items: formatAbcItems(abcData.rows),
  };
};

export const getProductAttributesAnalytics = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const attrData = await repo.fetchProductAttributeBreakdown(filters);
  return {
    period: { from_date: filters.from_date, to_date: filters.to_date },
    ...formatAttributeData(attrData),
  };
};

export const getProductReturnsAndDiscountsAnalytics = async (query = {}, user = null) => {
  const filters = normalizeAnalysisFilter(query, user);
  const data = await repo.fetchProductReturnsAndDiscountImpact(filters);
  return {
    period: { from_date: filters.from_date, to_date: filters.to_date },
    return_reasons: data.reasons.map((r) => ({
      return_reason: r.return_reason,
      stock_disposition: r.stock_disposition,
      item_count: Number(r.item_count || 0),
      returned_qty: roundQty(r.returned_qty),
      returned_amount: roundMoney(r.returned_amount),
    })),
    return_hotspots: data.hotspots.map((h) => ({
      product_id: Number(h.product_id),
      product_code: h.product_code,
      product_name: h.product_name,
      units_sold: roundQty(h.units_sold),
      returned_qty: roundQty(h.returned_qty),
      returned_amount: roundMoney(h.returned_amount),
      return_rate_pct: roundRate(h.return_rate_pct),
    })),
    discount_impact: data.discount_tiers.map((d) => ({
      discount_tier: d.discount_tier,
      line_count: Number(d.line_count || 0),
      units_sold: roundQty(d.units_sold),
      gross_amount: roundMoney(d.gross_amount),
      discount_amount: roundMoney(d.discount_amount),
      net_revenue: roundMoney(d.net_revenue),
      gross_profit: roundMoney(d.gross_profit),
      margin_pct: computePercentage(d.gross_profit, d.net_revenue),
    })),
  };
};
