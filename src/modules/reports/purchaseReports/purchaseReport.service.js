import * as repo from './purchaseReport.repository.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import {
  normalizeReportFilter,
  roundMoney,
  roundQty,
  computePercentage,
  formatDateOnly,
} from '../shared/reports.utils.js';

export const getPurchaseSummaryReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { summary, rows } = await repo.fetchPurchaseSummaryReport(filters);

  const gross = roundMoney(summary.gross_purchases);
  const returns = roundMoney(summary.returns_amount);
  const netPurchases = roundMoney(gross - returns);
  const totalPaid = roundMoney(summary.total_paid);

  return {
    summary: {
      total_po_count: Number(summary.total_po_count || 0),
      total_po_amount: roundMoney(summary.total_po_amount),
      grn_count: Number(summary.grn_count || 0),
      total_invoices: Number(summary.total_invoices || 0),
      subtotal: roundMoney(summary.subtotal),
      discount_amount: roundMoney(summary.discount_amount),
      taxable_amount: roundMoney(summary.taxable_amount),
      tax_amount: roundMoney(summary.tax_amount),
      freight_and_charges: roundMoney(summary.freight_and_charges),
      gross_purchases: gross,
      returns_amount: returns,
      net_purchases: netPurchases,
      total_paid: totalPaid,
      outstanding_payable: roundMoney(Math.max(0, netPurchases - totalPaid)),
    },
    items: rows.map((r) => ({
      date: formatDateOnly(r.report_date),
      invoice_count: Number(r.invoice_count || 0),
      taxable_amount: roundMoney(r.taxable_amount),
      tax_amount: roundMoney(r.tax_amount),
      gross_purchases: roundMoney(r.gross_purchases),
    })),
    meta: formatPaginationMeta(Number(summary.total_invoices || rows.length), filters.page, filters.limit),
  };
};

export const getPurchaseBySupplierReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { rows, total, summary } = await repo.fetchPurchaseBySupplierReport(filters);
  const grandNet = roundMoney(summary.total_net_purchases);

  const items = rows.map((r) => ({
    supplier_id: Number(r.supplier_id),
    supplier_code: r.supplier_code,
    supplier_name: r.supplier_name,
    gstin: r.gstin ?? null,
    invoice_count: Number(r.invoice_count || 0),
    subtotal: roundMoney(r.subtotal),
    discount_amount: roundMoney(r.discount_amount),
    taxable_amount: roundMoney(r.taxable_amount),
    tax_amount: roundMoney(r.tax_amount),
    gross_purchases: roundMoney(r.gross_purchases),
    return_count: Number(r.return_count || 0),
    returns_amount: roundMoney(r.returns_amount),
    net_purchases: roundMoney(r.net_purchases),
    paid_amount: roundMoney(r.paid_amount),
    last_purchase_date: formatDateOnly(r.last_purchase_date),
    share_percentage: computePercentage(r.net_purchases, grandNet),
  }));

  return {
    summary: {
      total_suppliers: Number(summary.total_suppliers || 0),
      total_gross_purchases: roundMoney(summary.total_gross_purchases),
      total_returns_amount: roundMoney(summary.total_returns_amount),
      total_net_purchases: grandNet,
      total_paid_amount: roundMoney(summary.total_paid_amount),
    },
    items,
    meta: formatPaginationMeta(total, filters.page, filters.limit),
  };
};

export const getPurchaseByProductReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { rows, total, summary } = await repo.fetchPurchaseByProductReport(filters);
  const grandTotal = roundMoney(summary.total_amount);

  const items = rows.map((r) => ({
    product_id: Number(r.product_id),
    product_code: r.product_code,
    product_name: r.product_name,
    category_name: r.category_name ?? null,
    brand_name: r.brand_name ?? null,
    unit_code: r.unit_code ?? null,
    invoice_count: Number(r.invoice_count || 0),
    quantity_purchased: roundQty(r.quantity_purchased),
    average_unit_cost: roundMoney(r.average_unit_cost),
    discount_amount: roundMoney(r.discount_amount),
    taxable_amount: roundMoney(r.taxable_amount),
    tax_amount: roundMoney(r.tax_amount),
    total_amount: roundMoney(r.total_amount),
    share_percentage: computePercentage(r.total_amount, grandTotal),
  }));

  return {
    summary: {
      total_products: Number(summary.total_products || 0),
      total_quantity: roundQty(summary.total_quantity),
      total_taxable: roundMoney(summary.total_taxable),
      total_tax: roundMoney(summary.total_tax),
      total_amount: grandTotal,
    },
    items,
    meta: formatPaginationMeta(total, filters.page, filters.limit),
  };
};

export const getPurchaseReturnsReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { rows, total, summary } = await repo.fetchPurchaseReturnsReport(filters);

  const items = rows.map((r) => ({
    id: Number(r.id),
    return_number: r.return_number,
    supplier_credit_note_number: r.supplier_credit_note_number ?? null,
    return_date: formatDateOnly(r.return_date),
    branch_name: r.branch_name,
    supplier_id: Number(r.supplier_id),
    supplier_code: r.supplier_code,
    supplier_name: r.supplier_name,
    purchase_invoice_id: Number(r.purchase_invoice_id),
    invoice_number: r.invoice_number,
    supplier_invoice_number: r.supplier_invoice_number,
    settlement_type: r.settlement_type,
    status: r.status,
    reason: r.reason ?? null,
    item_count: Number(r.item_count || 0),
    returned_quantity: roundQty(r.returned_quantity),
    subtotal: roundMoney(r.subtotal),
    tax_amount: roundMoney(r.tax_amount),
    grand_total: roundMoney(r.grand_total),
  }));

  return {
    summary: {
      total_returns: Number(summary.total_returns || 0),
      total_subtotal: roundMoney(summary.total_subtotal),
      total_tax_amount: roundMoney(summary.total_tax_amount),
      total_returns_amount: roundMoney(summary.total_returns_amount),
    },
    items,
    meta: formatPaginationMeta(total, filters.page, filters.limit),
  };
};
