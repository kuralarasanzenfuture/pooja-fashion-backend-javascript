import * as repo from './taxReport.repository.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import {
  normalizeReportFilter,
  roundMoney,
  roundQty,
  formatDateOnly,
  toIsoString,
} from '../shared/reports.utils.js';

export const getTaxSummaryReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { summary, slabs } = await repo.fetchTaxSummaryReport(filters);

  const outputTotal = roundMoney(
    Number(summary.output_cgst || 0) +
      Number(summary.output_sgst || 0) +
      Number(summary.output_igst || 0) +
      Number(summary.output_cess || 0)
  );
  const salesReturnTax = roundMoney(summary.sales_return_tax);
  const netOutputTax = roundMoney(outputTotal - salesReturnTax);

  const inputTotal = roundMoney(
    Number(summary.input_cgst || 0) +
      Number(summary.input_sgst || 0) +
      Number(summary.input_igst || 0) +
      Number(summary.input_cess || 0)
  );
  const purchaseReturnTax = roundMoney(summary.purchase_return_tax);
  const netInputCredit = roundMoney(inputTotal - purchaseReturnTax);

  const netPayable = roundMoney(netOutputTax - netInputCredit);

  return {
    summary: {
      sales_invoice_count: Number(summary.sales_invoice_count || 0),
      output_taxable_amount: roundMoney(summary.output_taxable_amount),
      output_cgst: roundMoney(summary.output_cgst),
      output_sgst: roundMoney(summary.output_sgst),
      output_igst: roundMoney(summary.output_igst),
      output_cess: roundMoney(summary.output_cess),
      gross_output_tax: outputTotal,
      sales_return_tax: salesReturnTax,
      net_output_tax: netOutputTax,
      purchase_invoice_count: Number(summary.purchase_invoice_count || 0),
      input_taxable_amount: roundMoney(summary.input_taxable_amount),
      input_cgst: roundMoney(summary.input_cgst),
      input_sgst: roundMoney(summary.input_sgst),
      input_igst: roundMoney(summary.input_igst),
      input_cess: roundMoney(summary.input_cess),
      gross_input_tax: inputTotal,
      purchase_return_tax: purchaseReturnTax,
      net_input_credit: netInputCredit,
      net_gst_payable: netPayable,
      tax_position: netPayable >= 0 ? 'PAYABLE' : 'INPUT_CREDIT_CARRYFORWARD',
    },
    slabs: slabs.map((sl) => ({
      gst_rate: roundMoney(sl.gst_rate),
      line_count: Number(sl.line_count || 0),
      taxable_amount: roundMoney(sl.taxable_amount),
      cgst_amount: roundMoney(sl.cgst_amount),
      sgst_amount: roundMoney(sl.sgst_amount),
      igst_amount: roundMoney(sl.igst_amount),
      total_tax: roundMoney(sl.total_tax),
    })),
  };
};

export const getGstSalesReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { rows, total, summary } = await repo.fetchGstSalesReport(filters);

  return {
    summary: {
      total_invoices: Number(summary.total_invoices || 0),
      b2b_count: Number(summary.b2b_count || 0),
      b2c_count: Number(summary.b2c_count || 0),
      total_taxable: roundMoney(summary.total_taxable),
      total_cgst: roundMoney(summary.total_cgst),
      total_sgst: roundMoney(summary.total_sgst),
      total_igst: roundMoney(summary.total_igst),
      total_cess: roundMoney(summary.total_cess),
      total_tax: roundMoney(summary.total_tax),
      total_invoice_value: roundMoney(summary.total_invoice_value),
    },
    items: rows.map((r) => ({
      id: Number(r.id),
      sale_number: r.sale_number,
      invoice_number: r.invoice_number ?? null,
      sale_type: r.sale_type,
      sale_date: toIsoString(r.sale_date),
      status: r.status,
      branch_name: r.branch_name,
      customer_id: r.customer_id ? Number(r.customer_id) : null,
      customer_name: r.customer_name,
      customer_gstin: r.customer_gstin ?? null,
      gst_registration_type: r.gst_registration_type,
      supply_type: r.supply_type,
      taxable_amount: roundMoney(r.taxable_amount),
      cgst_amount: roundMoney(r.cgst_amount),
      sgst_amount: roundMoney(r.sgst_amount),
      igst_amount: roundMoney(r.igst_amount),
      cess_amount: roundMoney(r.cess_amount),
      total_tax: roundMoney(r.total_tax),
      grand_total: roundMoney(r.grand_total),
    })),
    meta: formatPaginationMeta(total, filters.page, filters.limit),
  };
};

export const getGstPurchasesReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { rows, total, summary } = await repo.fetchGstPurchasesReport(filters);

  return {
    summary: {
      total_invoices: Number(summary.total_invoices || 0),
      registered_supplier_count: Number(summary.registered_supplier_count || 0),
      total_taxable: roundMoney(summary.total_taxable),
      total_cgst: roundMoney(summary.total_cgst),
      total_sgst: roundMoney(summary.total_sgst),
      total_igst: roundMoney(summary.total_igst),
      total_cess: roundMoney(summary.total_cess),
      total_input_tax: roundMoney(summary.total_input_tax),
      total_invoice_value: roundMoney(summary.total_invoice_value),
    },
    items: rows.map((r) => ({
      id: Number(r.id),
      invoice_number: r.invoice_number,
      supplier_invoice_number: r.supplier_invoice_number,
      invoice_date: formatDateOnly(r.invoice_date),
      status: r.status,
      branch_name: r.branch_name,
      supplier_id: Number(r.supplier_id),
      supplier_code: r.supplier_code,
      supplier_name: r.supplier_name,
      supplier_gstin: r.supplier_gstin ?? null,
      gst_registration_type: r.gst_registration_type,
      taxable_amount: roundMoney(r.taxable_amount),
      cgst_amount: roundMoney(r.cgst_amount),
      sgst_amount: roundMoney(r.sgst_amount),
      igst_amount: roundMoney(r.igst_amount),
      cess_amount: roundMoney(r.cess_amount),
      total_tax: roundMoney(r.total_tax),
      grand_total: roundMoney(r.grand_total),
    })),
    meta: formatPaginationMeta(total, filters.page, filters.limit),
  };
};

export const getTaxCollectionReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { byRate, dailyRows } = await repo.fetchTaxCollectionReport(filters);

  const slabItems = byRate.map((r) => ({
    tax_rate: roundMoney(r.tax_rate),
    cgst_rate: roundMoney(r.cgst_rate),
    sgst_rate: roundMoney(r.sgst_rate),
    igst_rate: roundMoney(r.igst_rate),
    invoice_count: Number(r.invoice_count || 0),
    total_quantity: roundQty(r.total_quantity),
    taxable_amount: roundMoney(r.taxable_amount),
    cgst_amount: roundMoney(r.cgst_amount),
    sgst_amount: roundMoney(r.sgst_amount),
    igst_amount: roundMoney(r.igst_amount),
    tax_collected: roundMoney(r.tax_collected),
  }));

  const timeline = dailyRows.map((d) => ({
    date: formatDateOnly(d.report_date),
    taxable_sales: roundMoney(d.taxable_sales),
    cgst_collected: roundMoney(d.cgst_collected),
    sgst_collected: roundMoney(d.sgst_collected),
    igst_collected: roundMoney(d.igst_collected),
    cess_collected: roundMoney(d.cess_collected),
    gross_tax_collected: roundMoney(d.gross_tax_collected),
    tax_reversed: roundMoney(d.tax_reversed),
    net_tax_collected: roundMoney(d.net_tax_collected),
  }));

  return {
    summary: {
      slab_count: slabItems.length,
      total_taxable_sales: roundMoney(slabItems.reduce((s, r) => s + r.taxable_amount, 0)),
      total_cgst: roundMoney(slabItems.reduce((s, r) => s + r.cgst_amount, 0)),
      total_sgst: roundMoney(slabItems.reduce((s, r) => s + r.sgst_amount, 0)),
      total_igst: roundMoney(slabItems.reduce((s, r) => s + r.igst_amount, 0)),
      total_tax_collected: roundMoney(slabItems.reduce((s, r) => s + r.tax_collected, 0)),
    },
    slabs: slabItems,
    daily_collection: timeline,
    meta: formatPaginationMeta(timeline.length, filters.page, filters.limit),
  };
};
