import * as repo from './inventoryReport.repository.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import {
  normalizeReportFilter,
  roundMoney,
  roundQty,
  computePercentage,
  formatDateOnly,
  toIsoString,
} from '../shared/reports.utils.js';

export const getCurrentStockReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { rows, total, summary } = await repo.fetchCurrentStockReport(filters);

  return {
    summary: {
      total_records: Number(summary.total_records || 0),
      total_on_hand: roundQty(summary.total_on_hand),
      total_reserved: roundQty(summary.total_reserved),
      total_available: roundQty(summary.total_available),
      total_stock_value: roundMoney(summary.total_stock_value),
    },
    items: rows.map((r) => ({
      stock_balance_id: Number(r.stock_balance_id),
      stock_location_id: Number(r.stock_location_id),
      location_code: r.location_code,
      location_name: r.location_name,
      location_type: r.location_type,
      branch_id: Number(r.branch_id),
      branch_name: r.branch_name,
      product_id: Number(r.product_id),
      product_code: r.product_code,
      product_name: r.product_name,
      variant_id: Number(r.variant_id),
      variant_code: r.variant_code ?? null,
      variant_name: r.variant_name ?? null,
      sku: r.sku,
      category_name: r.category_name ?? null,
      brand_name: r.brand_name ?? null,
      quantity_on_hand: roundQty(r.quantity_on_hand),
      quantity_reserved: roundQty(r.quantity_reserved),
      available_quantity: roundQty(r.available_quantity),
      average_cost: roundMoney(r.average_cost),
      stock_value: roundMoney(r.stock_value),
      updated_at: toIsoString(r.updated_at),
    })),
    meta: formatPaginationMeta(total, filters.page, filters.limit),
  };
};

export const getStockMovementReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { rows, byType, total, summary } = await repo.fetchStockMovementReport(filters);

  return {
    summary: {
      total_movements: Number(summary.total_movements || 0),
      total_quantity_in: roundQty(summary.total_quantity_in),
      total_quantity_out: roundQty(summary.total_quantity_out),
      net_quantity_change: roundQty(summary.net_quantity_change),
      total_in_value: roundMoney(summary.total_in_value),
      total_out_value: roundMoney(summary.total_out_value),
      breakdown_by_type: byType.map((t) => ({
        movement_type: t.movement_type,
        count: Number(t.count || 0),
        quantity_in: roundQty(t.quantity_in),
        quantity_out: roundQty(t.quantity_out),
      })),
    },
    items: rows.map((r) => ({
      id: Number(r.id),
      movement_number: r.movement_number,
      movement_date: toIsoString(r.movement_date),
      movement_type: r.movement_type,
      branch_name: r.branch_name,
      location_name: r.location_name,
      product_id: Number(r.product_id),
      product_code: r.product_code,
      product_name: r.product_name,
      variant_id: Number(r.variant_id),
      variant_name: r.variant_name ?? null,
      quantity_in: roundQty(r.quantity_in),
      quantity_out: roundQty(r.quantity_out),
      unit_cost: roundMoney(r.unit_cost),
      balance_after: r.balance_after !== null ? roundQty(r.balance_after) : null,
      source_type: r.source_type ?? null,
      source_id: r.source_id ? Number(r.source_id) : null,
      remarks: r.remarks ?? null,
    })),
    meta: formatPaginationMeta(total, filters.page, filters.limit),
  };
};

export const getStockValuationReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { rows, total, summary, groupBy } = await repo.fetchStockValuationReport(filters);

  const totalCost = roundMoney(summary.total_cost_value);
  const totalRetail = roundMoney(summary.total_retail_value);
  const potentialMargin = roundMoney(totalRetail - totalCost);

  return {
    summary: {
      group_by: groupBy,
      total_groups: Number(summary.total_groups || 0),
      total_on_hand: roundQty(summary.total_on_hand),
      total_reserved: roundQty(summary.total_reserved),
      total_available: roundQty(summary.total_available),
      total_cost_value: totalCost,
      total_retail_value: totalRetail,
      potential_margin: potentialMargin,
      potential_margin_percentage: computePercentage(potentialMargin, totalRetail),
    },
    items: rows.map((r) => {
      const costVal = roundMoney(r.cost_value);
      const retailVal = roundMoney(r.retail_value);
      const margin = roundMoney(retailVal - costVal);
      return {
        group_id: r.group_id ? Number(r.group_id) : null,
        group_code: r.group_code ?? null,
        group_name: r.group_name ?? 'Uncategorized',
        category_name: r.category_name ?? undefined,
        brand_name: r.brand_name ?? undefined,
        branch_name: r.branch_name ?? undefined,
        variant_count: Number(r.variant_count || 0),
        quantity_on_hand: roundQty(r.quantity_on_hand),
        quantity_reserved: roundQty(r.quantity_reserved),
        available_quantity: roundQty(r.available_quantity),
        cost_value: costVal,
        retail_value: retailVal,
        potential_margin: margin,
        share_percentage: computePercentage(costVal, totalCost),
      };
    }),
    meta: formatPaginationMeta(total, filters.page, filters.limit),
  };
};

export const getLowStockReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { rows, total, summary } = await repo.fetchLowStockReport(filters);
  const threshold = Number(summary.threshold ?? 10);

  return {
    summary: {
      threshold,
      total_low_stock_variants: Number(summary.total_low_stock_variants || 0),
      out_of_stock_count: Number(summary.out_of_stock_count || 0),
      low_stock_count: Number(summary.low_stock_count || 0),
    },
    items: rows.map((r) => {
      const avail = roundQty(r.available_quantity);
      const status =
        avail <= 0 ? 'out_of_stock' : avail <= threshold * 0.3 ? 'critical' : 'low';
      return {
        product_id: Number(r.product_id),
        product_code: r.product_code,
        product_name: r.product_name,
        variant_id: Number(r.variant_id),
        variant_code: r.variant_code ?? null,
        variant_name: r.variant_name ?? null,
        category_name: r.category_name ?? null,
        brand_name: r.brand_name ?? null,
        quantity_on_hand: roundQty(r.quantity_on_hand),
        quantity_reserved: roundQty(r.quantity_reserved),
        available_quantity: avail,
        threshold,
        shortfall: roundQty(Math.max(0, threshold - avail)),
        average_cost: roundMoney(r.average_cost),
        stock_status: status,
      };
    }),
    meta: formatPaginationMeta(total, filters.page, filters.limit),
  };
};

export const getDeadStockReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { rows, total, summary } = await repo.fetchDeadStockReport(filters);

  return {
    summary: {
      lookback_days: Number(summary.lookback_days || 90),
      total_dead_variants: Number(summary.total_dead_variants || 0),
      total_dead_quantity: roundQty(summary.total_dead_quantity),
      total_tied_up_capital: roundMoney(summary.total_tied_up_capital),
    },
    items: rows.map((r) => ({
      product_id: Number(r.product_id),
      product_code: r.product_code,
      product_name: r.product_name,
      variant_id: Number(r.variant_id),
      variant_code: r.variant_code ?? null,
      variant_name: r.variant_name ?? null,
      category_name: r.category_name ?? null,
      brand_name: r.brand_name ?? null,
      quantity_on_hand: roundQty(r.quantity_on_hand),
      available_quantity: roundQty(r.available_quantity),
      average_cost: roundMoney(r.average_cost),
      tied_up_capital: roundMoney(r.tied_up_capital),
      last_sale_date: formatDateOnly(r.last_sale_date),
    })),
    meta: formatPaginationMeta(total, filters.page, filters.limit),
  };
};

const formatVelocityResponse = (res, filters) => {
  const days = Math.max(1, Number(res.summary.period_days || 30));
  return {
    summary: {
      mode: res.summary.mode,
      period_days: days,
      total_products: Number(res.summary.total_products || 0),
      total_quantity_sold: roundQty(res.summary.total_quantity_sold),
      total_revenue: roundMoney(res.summary.total_revenue),
      total_stock_value: roundMoney(res.summary.total_stock_value),
    },
    items: res.rows.map((r) => {
      const qtySold = roundQty(r.quantity_sold);
      const velocityPerDay = roundQty(qtySold / days);
      const avail = roundQty(r.current_available);
      return {
        product_id: Number(r.product_id),
        product_code: r.product_code,
        product_name: r.product_name,
        category_name: r.category_name ?? null,
        brand_name: r.brand_name ?? null,
        invoice_count: Number(r.invoice_count || 0),
        quantity_sold: qtySold,
        total_revenue: roundMoney(r.total_revenue),
        current_on_hand: roundQty(r.current_on_hand),
        current_available: avail,
        current_stock_value: roundMoney(r.current_stock_value),
        velocity_per_day: velocityPerDay,
        estimated_days_of_stock:
          velocityPerDay > 0 ? Math.round(avail / velocityPerDay) : null,
      };
    }),
    meta: formatPaginationMeta(res.total, filters.page, filters.limit),
  };
};

export const getFastMovingReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const res = await repo.fetchProductVelocityReport(filters, 'fast');
  return formatVelocityResponse(res, filters);
};

export const getSlowMovingReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const res = await repo.fetchProductVelocityReport(filters, 'slow');
  return formatVelocityResponse(res, filters);
};
