import { roundMoney, roundQty } from '../POS/shared/pos.utils.js';
import { MONTH_LABELS } from './dashboard.types.js';

export const computeGrowthPercentage = (currentVal, previousVal) => {
  const curr = roundMoney(currentVal);
  const prev = roundMoney(previousVal);
  if (prev === 0) {
    return curr > 0 ? 100 : 0;
  }
  return roundMoney(((curr - prev) / prev) * 100);
};

export const toDashboardSummaryDTO = (salesRow = {}, returnsRow = {}, heldRow = {}) => {
  const todaySales = roundMoney(salesRow.today_sales);
  const yesterdaySales = roundMoney(salesRow.yesterday_sales);
  const thisWeekSales = roundMoney(salesRow.this_week_sales);
  const thisMonthSales = roundMoney(salesRow.this_month_sales);
  const lastMonthSales = roundMoney(salesRow.last_month_sales);
  const thisYearSales = roundMoney(salesRow.this_year_sales);
  const totalSalesAmount = roundMoney(salesRow.total_sales_amount);
  const totalInvoices = Number(salesRow.total_invoices || 0);
  const pendingSalesInvoices = Number(salesRow.pending_sales_invoices || 0);
  const pendingSalesAmount = roundMoney(salesRow.pending_sales_amount);
  const salesReturnAmount = roundMoney(returnsRow.sales_return_amount);
  const averageBillValue = totalInvoices > 0 ? roundMoney(totalSalesAmount / totalInvoices) : 0;

  return {
    today_sales: todaySales,
    yesterday_sales: yesterdaySales,
    this_week_sales: thisWeekSales,
    this_month_sales: thisMonthSales,
    last_month_sales: lastMonthSales,
    this_year_sales: thisYearSales,
    sales_growth_percentage: computeGrowthPercentage(todaySales, yesterdaySales),
    monthly_growth_percentage: computeGrowthPercentage(thisMonthSales, lastMonthSales),
    sales_return_amount: salesReturnAmount,
    net_sales_amount: roundMoney(totalSalesAmount - salesReturnAmount),
    average_bill_value: averageBillValue,
    total_invoices: totalInvoices,
    pending_sales_invoices: pendingSalesInvoices,
    pending_sales_amount: pendingSalesAmount,
    total_sales_amount: totalSalesAmount,
    today_return_amount: roundMoney(returnsRow.today_return_amount),
    this_month_return_amount: roundMoney(returnsRow.this_month_return_amount),
    held_bills_count: Number(heldRow.held_bills_count || 0),
  };
};

export const toDailySalesTrendDTO = (rows = []) =>
  rows.map((r) => {
    const grossSales = roundMoney(r.gross_sales);
    const returnsAmount = roundMoney(r.returns_amount);
    return {
      date: r.sale_day instanceof Date ? r.sale_day.toISOString().slice(0, 10) : String(r.sale_day).slice(0, 10),
      invoice_count: Number(r.invoice_count || 0),
      gross_sales: grossSales,
      returns_amount: returnsAmount,
      net_sales: roundMoney(grossSales - returnsAmount),
    };
  });

export const toMonthlyComparisonDTO = (rows = [], year) => {
  const byMonth = new Map(rows.map((r) => [Number(r.month_num), r]));
  const series = [];
  let totalCurrentYear = 0;
  let totalPreviousYear = 0;

  for (let m = 1; m <= 12; m += 1) {
    const r = byMonth.get(m) || {};
    const currentSales = roundMoney(r.current_year_sales || 0);
    const previousSales = roundMoney(r.previous_year_sales || 0);
    totalCurrentYear = roundMoney(totalCurrentYear + currentSales);
    totalPreviousYear = roundMoney(totalPreviousYear + previousSales);

    series.push({
      month: m,
      month_label: MONTH_LABELS[m - 1],
      current_year_sales: currentSales,
      previous_year_sales: previousSales,
      invoice_count: Number(r.current_invoice_count || 0),
      growth_percentage: computeGrowthPercentage(currentSales, previousSales),
    });
  }

  return {
    year: Number(year),
    previous_year: Number(year) - 1,
    total_current_year: totalCurrentYear,
    total_previous_year: totalPreviousYear,
    yearly_growth_percentage: computeGrowthPercentage(totalCurrentYear, totalPreviousYear),
    series,
  };
};

export const toSalesByPaymentMethodDTO = (rows = []) => {
  const grandTotal = rows.reduce((sum, r) => sum + Number(r.total_amount || 0), 0);
  return {
    total_collected: roundMoney(grandTotal),
    breakdown: rows.map((r) => {
      const amount = roundMoney(r.total_amount);
      return {
        payment_method_id: String(r.payment_method_id),
        method_code: r.method_code,
        method_name: r.method_name,
        method_type: r.method_type,
        transaction_count: Number(r.transaction_count || 0),
        total_amount: amount,
        percentage_share: grandTotal > 0 ? roundMoney((amount / grandTotal) * 100) : 0,
      };
    }),
  };
};

export const toSalesByCategoryDTO = (rows = []) => {
  const grandTotal = rows.reduce((sum, r) => sum + Number(r.total_sales || 0), 0);
  return {
    total_category_sales: roundMoney(grandTotal),
    categories: rows.map((r) => {
      const sales = roundMoney(r.total_sales);
      return {
        category_id: String(r.category_id),
        category_code: r.category_code,
        category_name: r.category_name,
        quantity_sold: roundQty(r.quantity_sold),
        invoice_count: Number(r.invoice_count || 0),
        total_sales: sales,
        percentage_share: grandTotal > 0 ? roundMoney((sales / grandTotal) * 100) : 0,
      };
    }),
  };
};
