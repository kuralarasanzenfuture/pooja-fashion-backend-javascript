import * as repo from './supplierReport.repository.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import {
  normalizeReportFilter,
  roundMoney,
  formatDateOnly,
} from '../shared/reports.utils.js';

export const getSupplierPurchasesReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { rows, total, summary } = await repo.fetchSupplierPurchasesReport(filters);

  return {
    summary: {
      total_suppliers: Number(summary.total_suppliers || 0),
      total_invoices: Number(summary.total_invoices || 0),
      total_gross_purchases: roundMoney(summary.total_gross_purchases),
      total_returns_amount: roundMoney(summary.total_returns_amount),
      total_net_purchases: roundMoney(summary.total_net_purchases),
    },
    items: rows.map((r) => ({
      supplier_id: Number(r.supplier_id),
      supplier_code: r.supplier_code,
      supplier_name: r.supplier_name,
      group_name: r.group_name ?? null,
      gstin: r.gstin ?? null,
      phone: r.phone ?? null,
      po_count: Number(r.po_count || 0),
      invoice_count: Number(r.invoice_count || 0),
      taxable_amount: roundMoney(r.taxable_amount),
      tax_amount: roundMoney(r.tax_amount),
      gross_purchases: roundMoney(r.gross_purchases),
      return_count: Number(r.return_count || 0),
      returns_amount: roundMoney(r.returns_amount),
      net_purchases: roundMoney(r.net_purchases),
      last_purchase_date: formatDateOnly(r.last_purchase_date),
    })),
    meta: formatPaginationMeta(total, filters.page, filters.limit),
  };
};

export const getSupplierDueReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { rows, total, summary } = await repo.fetchSupplierDueReport(filters);

  return {
    summary: {
      total_suppliers: Number(summary.total_suppliers || 0),
      total_billed: roundMoney(summary.total_billed),
      total_settled: roundMoney(summary.total_settled),
      total_payable: roundMoney(summary.total_payable),
    },
    items: rows.map((r) => {
      const bal = roundMoney(r.balance_payable);
      const limit = roundMoney(r.credit_limit);
      return {
        supplier_id: Number(r.supplier_id),
        supplier_code: r.supplier_code,
        supplier_name: r.supplier_name,
        supplier_type: r.supplier_type,
        phone: r.phone ?? null,
        gstin: r.gstin ?? null,
        group_name: r.group_name ?? null,
        status: r.status,
        credit_limit: limit,
        credit_days: Number(r.credit_days || 0),
        total_billed: roundMoney(r.total_credits),
        total_settled: roundMoney(r.total_debits),
        balance_payable: bal,
        over_credit_limit: limit > 0 && bal > limit,
        last_transaction_date: formatDateOnly(r.last_transaction_date),
      };
    }),
    meta: formatPaginationMeta(total, filters.page, filters.limit),
  };
};

export const getSupplierStatementsReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const data = await repo.fetchSupplierStatementsReport(filters);

  if (filters.supplier_id && !data.supplier) {
    throw new NotFoundError(`Supplier with ID ${filters.supplier_id} not found`);
  }

  if (data.supplier) {
    const entries = data.entries.map((e) => ({
      id: Number(e.id),
      transaction_no: e.transaction_no,
      transaction_date: formatDateOnly(e.transaction_date),
      transaction_type: e.transaction_type,
      reference_type: e.reference_type ?? null,
      reference_id: e.reference_id ? Number(e.reference_id) : null,
      reference_no: e.reference_no ?? null,
      debit_amount: roundMoney(e.debit_amount),
      credit_amount: roundMoney(e.credit_amount),
      running_balance: roundMoney(e.running_balance),
      description: e.description ?? null,
    }));

    const totalCredits = roundMoney(entries.reduce((s, e) => s + e.credit_amount, 0));
    const totalDebits = roundMoney(entries.reduce((s, e) => s + e.debit_amount, 0));
    const opening = roundMoney(data.opening_balance);
    const closing = entries.length
      ? entries[entries.length - 1].running_balance
      : opening;

    return {
      supplier: {
        id: Number(data.supplier.id),
        supplier_code: data.supplier.supplier_code,
        supplier_name: data.supplier.supplier_name,
        gstin: data.supplier.gstin ?? null,
        phone: data.supplier.phone ?? null,
        email: data.supplier.email ?? null,
        credit_limit: roundMoney(data.supplier.credit_limit),
        credit_days: Number(data.supplier.credit_days || 0),
      },
      summary: {
        opening_balance: opening,
        total_credits: totalCredits,
        total_debits: totalDebits,
        closing_balance: roundMoney(closing),
        entry_count: entries.length,
      },
      items: entries,
    };
  }

  const totalCredits = roundMoney(data.summary?.total_credits);
  const totalDebits = roundMoney(data.summary?.total_debits);
  return {
    summary: {
      total_entries: Number(data.total || 0),
      total_credits: totalCredits,
      total_debits: totalDebits,
      net_payable_change: roundMoney(totalCredits - totalDebits),
    },
    items: data.entries.map((e) => ({
      id: Number(e.id),
      supplier_id: Number(e.supplier_id),
      supplier_code: e.supplier_code,
      supplier_name: e.supplier_name,
      transaction_no: e.transaction_no,
      transaction_date: formatDateOnly(e.transaction_date),
      transaction_type: e.transaction_type,
      reference_no: e.reference_no ?? null,
      debit_amount: roundMoney(e.debit_amount),
      credit_amount: roundMoney(e.credit_amount),
      description: e.description ?? null,
    })),
    meta: formatPaginationMeta(data.total, filters.page, filters.limit),
  };
};
