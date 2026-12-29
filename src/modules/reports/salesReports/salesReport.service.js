import * as repo from './salesReport.repository.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import {
  normalizeReportFilter,
  roundMoney,
  roundQty,
  computePercentage,
  formatDateOnly,
  getMonthLabel,
} from '../shared/reports.utils.js';

export const getDailySalesReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const {
    rows,
    total,
    summary,
    targetDate,
    targetYear,
    dailySeriesRows,
    monthlyRows,
    hourlyRows,
    eventRows,
  } = await repo.fetchDailySalesReport(filters);

  const mapDailyItem = (r) => ({
    date: formatDateOnly(r.report_date),
    invoice_count: Number(r.invoice_count || 0),
    pos_bill_count: Number(r.pos_bill_count || 0),
    tax_invoice_count: Number(r.tax_invoice_count || 0),
    total_quantity: roundQty(r.total_quantity),
    subtotal: roundMoney(r.subtotal),
    discount_amount: roundMoney(r.discount_amount),
    taxable_amount: roundMoney(r.taxable_amount),
    tax_amount: roundMoney(r.tax_amount),
    gross_sales: roundMoney(r.gross_sales),
    return_count: Number(r.return_count || 0),
    returns_amount: roundMoney(r.returns_amount),
    net_sales: roundMoney(r.net_sales),
    paid_amount: roundMoney(r.paid_amount),
    due_amount: roundMoney(r.due_amount),
  });

  const items = rows.map(mapDailyItem);

  const hourly_series = (hourlyRows || []).map((h) => ({
    hour: Number(h.hour_of_day),
    bill_count: Number(h.bill_count || 0),
    return_count: Number(h.return_count || 0),
    gross_sales: roundMoney(h.gross_sales),
    returns_amount: roundMoney(h.returns_amount),
    net_sales: roundMoney(h.net_sales),
    paid_amount: roundMoney(h.paid_amount),
  }));

  const intraday_events = (eventRows || []).map((ev) => ({
    id: Number(ev.id),
    event_type: ev.event_type,
    ref_number: ev.ref_number,
    invoice_number: ev.invoice_number ?? null,
    sale_type: ev.sale_type,
    status: ev.status,
    customer_name: ev.customer_name,
    item_count: Number(ev.item_count || 0),
    total_quantity: roundQty(ev.total_quantity),
    gross_sales: roundMoney(ev.gross_sales),
    returns_amount: roundMoney(ev.returns_amount),
    net_sales: roundMoney(ev.net_sales),
    paid_amount: roundMoney(ev.paid_amount),
    due_amount: roundMoney(ev.due_amount),
    local_ts: ev.local_ts,
    hour: Number(ev.hour_of_day || 0),
    minute: Number(ev.minute_of_hour || 0),
  }));

  const daily_series = (dailySeriesRows || []).map((r) => ({
    date: formatDateOnly(r.report_date),
    invoice_count: Number(r.invoice_count || 0),
    gross_sales: roundMoney(r.gross_sales),
    returns_amount: roundMoney(r.returns_amount),
    net_sales: roundMoney(r.net_sales),
    paid_amount: roundMoney(r.paid_amount),
  }));

  const monthly_series = (monthlyRows || []).map((r) => ({
    month_key: `${r.year}-${String(r.month_number).padStart(2, '0')}`,
    year: Number(r.year),
    month_number: Number(r.month_number),
    month_label: `${getMonthLabel(r.month_number)} ${r.year}`,
    invoice_count: Number(r.invoice_count || 0),
    gross_sales: roundMoney(r.gross_sales),
    returns_amount: roundMoney(r.returns_amount),
    net_sales: roundMoney(r.net_sales),
  }));

  const peakHourEntry = hourly_series.reduce(
    (best, cur) =>
      cur.gross_sales > best.gross_sales ||
      (cur.gross_sales === best.gross_sales && cur.bill_count > best.bill_count)
        ? cur
        : best,
    { hour: null, gross_sales: -1, net_sales: 0, bill_count: 0 }
  );

  const totalDays = Number(summary.total_days || 0);
  const totalNet = roundMoney(summary.total_net_sales);

  return {
    summary: {
      total_days: totalDays,
      total_invoices: Number(summary.total_invoices || 0),
      total_quantity: roundQty(summary.total_quantity),
      total_subtotal: roundMoney(summary.total_subtotal),
      total_discount: roundMoney(summary.total_discount),
      total_taxable: roundMoney(summary.total_taxable),
      total_tax: roundMoney(summary.total_tax),
      total_gross_sales: roundMoney(summary.total_gross_sales),
      total_returns: Number(summary.total_returns || 0),
      total_returns_amount: roundMoney(summary.total_returns_amount),
      total_net_sales: totalNet,
      total_paid_amount: roundMoney(summary.total_paid_amount),
      total_due_amount: roundMoney(summary.total_due_amount),
      average_daily_sales: totalDays > 0 ? roundMoney(totalNet / totalDays) : 0,
      target_date: targetDate,
      target_year: targetYear,
      peak_hour: peakHourEntry.gross_sales > 0 ? peakHourEntry.hour : null,
      peak_hour_net_sales: peakHourEntry.gross_sales > 0 ? peakHourEntry.net_sales : 0,
      peak_hour_bills: peakHourEntry.gross_sales > 0 ? peakHourEntry.bill_count : 0,
    },
    items,
    hourly_series,
    intraday_events,
    daily_series,
    monthly_series,
    meta: formatPaginationMeta(total, filters.page, filters.limit),
  };
};

export const getMonthlySalesReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const rows = await repo.fetchMonthlySalesReport(filters);

  const items = rows.map((r) => ({
    month_key: `${r.year}-${String(r.month_number).padStart(2, '0')}`,
    year: Number(r.year),
    month_number: Number(r.month_number),
    month_label: `${getMonthLabel(r.month_number)} ${r.year}`,
    invoice_count: Number(r.invoice_count || 0),
    total_quantity: roundQty(r.total_quantity),
    subtotal: roundMoney(r.subtotal),
    discount_amount: roundMoney(r.discount_amount),
    taxable_amount: roundMoney(r.taxable_amount),
    tax_amount: roundMoney(r.tax_amount),
    gross_sales: roundMoney(r.gross_sales),
    return_count: Number(r.return_count || 0),
    returns_amount: roundMoney(r.returns_amount),
    net_sales: roundMoney(r.net_sales),
    paid_amount: roundMoney(r.paid_amount),
    due_amount: roundMoney(r.due_amount),
  }));

  const totals = items.reduce(
    (acc, it) => ({
      total_months: acc.total_months + 1,
      total_invoices: acc.total_invoices + it.invoice_count,
      total_quantity: roundQty(acc.total_quantity + it.total_quantity),
      total_discount: roundMoney(acc.total_discount + it.discount_amount),
      total_tax: roundMoney(acc.total_tax + it.tax_amount),
      total_gross_sales: roundMoney(acc.total_gross_sales + it.gross_sales),
      total_returns_amount: roundMoney(acc.total_returns_amount + it.returns_amount),
      total_net_sales: roundMoney(acc.total_net_sales + it.net_sales),
    }),
    {
      total_months: 0,
      total_invoices: 0,
      total_quantity: 0,
      total_discount: 0,
      total_tax: 0,
      total_gross_sales: 0,
      total_returns_amount: 0,
      total_net_sales: 0,
    }
  );

  return { summary: totals, items };
};

export const getSalesByProductReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { rows, total, summary } = await repo.fetchSalesByProductReport(filters);

  const totalSales = roundMoney(summary.total_sales);
  const items = rows.map((r) => ({
    product_id: Number(r.product_id),
    product_code: r.product_code,
    product_name: r.product_name,
    category_id: r.category_id ? Number(r.category_id) : null,
    category_name: r.category_name ?? null,
    brand_id: r.brand_id ? Number(r.brand_id) : null,
    brand_name: r.brand_name ?? null,
    invoice_count: Number(r.invoice_count || 0),
    quantity_sold: roundQty(r.quantity_sold),
    returned_quantity: roundQty(r.returned_quantity),
    net_quantity: roundQty(r.net_quantity),
    gross_amount: roundMoney(r.gross_amount),
    discount_amount: roundMoney(r.discount_amount),
    taxable_amount: roundMoney(r.taxable_amount),
    tax_amount: roundMoney(r.tax_amount),
    total_sales: roundMoney(r.total_sales),
    returned_amount: roundMoney(r.returned_amount),
    cost_amount: roundMoney(r.cost_amount),
    gross_profit: roundMoney(r.gross_profit),
    share_percentage: computePercentage(r.total_sales, totalSales),
  }));

  return {
    summary: {
      total_products: Number(summary.total_products || 0),
      total_quantity_sold: roundQty(summary.total_quantity_sold),
      total_returned_quantity: roundQty(summary.total_returned_quantity),
      total_taxable: roundMoney(summary.total_taxable),
      total_tax: roundMoney(summary.total_tax),
      total_sales: totalSales,
      total_cost: roundMoney(summary.total_cost),
      total_gross_profit: roundMoney(summary.total_gross_profit),
    },
    items,
    meta: formatPaginationMeta(total, filters.page, filters.limit),
  };
};

const formatDimensionSales = (rows = [], mapIdentity) => {
  const grandTotal = rows.reduce((s, r) => s + Number(r.total_sales || 0), 0);
  const items = rows.map((r) => ({
    ...mapIdentity(r),
    product_count: Number(r.product_count || 0),
    invoice_count: Number(r.invoice_count || 0),
    quantity_sold: roundQty(r.quantity_sold),
    discount_amount: roundMoney(r.discount_amount),
    taxable_amount: roundMoney(r.taxable_amount),
    tax_amount: roundMoney(r.tax_amount),
    total_sales: roundMoney(r.total_sales),
    cost_amount: roundMoney(r.cost_amount),
    gross_profit: roundMoney(r.gross_profit),
    share_percentage: computePercentage(r.total_sales, grandTotal),
  }));

  return {
    summary: {
      total_groups: items.length,
      total_quantity_sold: roundQty(items.reduce((s, i) => s + i.quantity_sold, 0)),
      total_taxable: roundMoney(items.reduce((s, i) => s + i.taxable_amount, 0)),
      total_tax: roundMoney(items.reduce((s, i) => s + i.tax_amount, 0)),
      total_sales: roundMoney(grandTotal),
      total_gross_profit: roundMoney(items.reduce((s, i) => s + i.gross_profit, 0)),
    },
    items,
  };
};

export const getSalesByCategoryReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const rows = await repo.fetchSalesByCategoryReport(filters);
  return formatDimensionSales(rows, (r) => ({
    category_id: Number(r.category_id),
    category_code: r.category_code,
    category_name: r.category_name,
  }));
};

export const getSalesByBrandReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const rows = await repo.fetchSalesByBrandReport(filters);
  return formatDimensionSales(rows, (r) => ({
    brand_id: r.brand_id ? Number(r.brand_id) : null,
    brand_code: r.brand_code,
    brand_name: r.brand_name,
  }));
};

export const getSalesByEmployeeReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const rows = await repo.fetchSalesByEmployeeReport(filters);
  const grandTotal = rows.reduce((s, r) => s + Number(r.total_sales || 0), 0);

  const items = rows.map((r) => {
    const invoices = Number(r.invoice_count || 0);
    const salesTotal = roundMoney(r.total_sales);
    return {
      user_id: r.user_id ? Number(r.user_id) : null,
      employee_id: r.employee_id ? Number(r.employee_id) : null,
      employee_code: r.employee_code ?? null,
      employee_name: r.employee_name,
      username: r.username ?? null,
      invoice_count: invoices,
      total_quantity: roundQty(r.total_quantity),
      discount_amount: roundMoney(r.discount_amount),
      taxable_amount: roundMoney(r.taxable_amount),
      tax_amount: roundMoney(r.tax_amount),
      total_sales: salesTotal,
      paid_amount: roundMoney(r.paid_amount),
      average_bill_value: invoices > 0 ? roundMoney(salesTotal / invoices) : 0,
      share_percentage: computePercentage(salesTotal, grandTotal),
    };
  });

  return {
    summary: {
      total_employees: items.length,
      total_invoices: items.reduce((s, i) => s + i.invoice_count, 0),
      total_sales: roundMoney(grandTotal),
      total_paid_amount: roundMoney(items.reduce((s, i) => s + i.paid_amount, 0)),
    },
    items,
  };
};

export const getSalesByPaymentMethodReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const rows = await repo.fetchSalesByPaymentMethodReport(filters);
  const totalCollected = rows.reduce((s, r) => s + Number(r.collected_amount || 0), 0);

  const items = rows.map((r) => ({
    payment_method_id: Number(r.payment_method_id),
    method_code: r.method_code,
    method_name: r.method_name,
    method_type: r.method_type,
    transaction_count: Number(r.transaction_count || 0),
    collected_amount: roundMoney(r.collected_amount),
    refund_count: Number(r.refund_count || 0),
    refunded_amount: roundMoney(r.refunded_amount),
    net_amount: roundMoney(r.net_amount),
    share_percentage: computePercentage(r.collected_amount, totalCollected),
  }));

  return {
    summary: {
      total_methods: items.length,
      total_transactions: items.reduce((s, i) => s + i.transaction_count, 0),
      total_collected: roundMoney(totalCollected),
      total_refunded: roundMoney(items.reduce((s, i) => s + i.refunded_amount, 0)),
      total_net_amount: roundMoney(items.reduce((s, i) => s + i.net_amount, 0)),
    },
    items,
  };
};
