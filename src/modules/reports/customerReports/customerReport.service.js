import * as repo from './customerReport.repository.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import {
  normalizeReportFilter,
  roundMoney,
  roundQty,
  formatDateOnly,
  toIsoString,
} from '../shared/reports.utils.js';

export const getCustomerSalesReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { rows, total, summary } = await repo.fetchCustomerSalesReport(filters);

  return {
    summary: {
      total_customers: Number(summary.total_customers || 0),
      total_invoices: Number(summary.total_invoices || 0),
      total_gross_sales: roundMoney(summary.total_gross_sales),
      total_returns_amount: roundMoney(summary.total_returns_amount),
      total_net_sales: roundMoney(summary.total_net_sales),
      total_due_amount: roundMoney(summary.total_due_amount),
    },
    items: rows.map((r) => {
      const inv = Number(r.invoice_count || 0);
      const net = roundMoney(r.net_sales);
      return {
        customer_id: Number(r.customer_id),
        customer_code: r.customer_code,
        display_name: r.display_name,
        customer_type: r.customer_type,
        phone: r.phone ?? null,
        group_name: r.group_name ?? null,
        invoice_count: inv,
        total_quantity: roundQty(r.total_quantity),
        gross_sales: roundMoney(r.gross_sales),
        return_count: Number(r.return_count || 0),
        returns_amount: roundMoney(r.returns_amount),
        net_sales: net,
        paid_amount: roundMoney(r.paid_amount),
        due_amount: roundMoney(r.due_amount),
        average_bill_value: inv > 0 ? roundMoney(roundMoney(r.gross_sales) / inv) : 0,
        last_sale_date: formatDateOnly(r.last_sale_date),
      };
    }),
    meta: formatPaginationMeta(total, filters.page, filters.limit),
  };
};

export const getCustomerDueReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { rows, total, summary } = await repo.fetchCustomerDueReport(filters);

  return {
    summary: {
      total_customers: Number(summary.total_customers || 0),
      total_debits: roundMoney(summary.total_debits),
      total_credits: roundMoney(summary.total_credits),
      total_receivable: roundMoney(summary.total_receivable),
    },
    items: rows.map((r) => {
      const bal = roundMoney(r.balance_due);
      const limit = roundMoney(r.credit_limit);
      return {
        customer_id: Number(r.customer_id),
        customer_code: r.customer_code,
        display_name: r.display_name,
        customer_type: r.customer_type,
        phone: r.phone ?? null,
        group_name: r.group_name ?? null,
        status: r.status,
        credit_limit: limit,
        credit_days: Number(r.credit_days || 0),
        total_debits: roundMoney(r.total_debits),
        total_credits: roundMoney(r.total_credits),
        balance_due: bal,
        over_credit_limit: limit > 0 && bal > limit,
        last_transaction_date: toIsoString(r.last_transaction_date),
      };
    }),
    meta: formatPaginationMeta(total, filters.page, filters.limit),
  };
};

export const getCustomerStatementsReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const data = await repo.fetchCustomerStatementsReport(filters);

  if (filters.customer_id && !data.customer) {
    throw new NotFoundError(`Customer with ID ${filters.customer_id} not found`);
  }

  if (data.customer) {
    const entries = data.entries.map((e) => ({
      id: Number(e.id),
      transaction_no: e.transaction_no,
      transaction_date: toIsoString(e.transaction_date),
      transaction_type: e.transaction_type,
      reference_type: e.reference_type ?? null,
      reference_id: e.reference_id ? Number(e.reference_id) : null,
      reference_no: e.reference_no ?? null,
      debit_amount: roundMoney(e.debit_amount),
      credit_amount: roundMoney(e.credit_amount),
      running_balance: roundMoney(e.running_balance),
      description: e.description ?? null,
    }));

    const totalDebits = roundMoney(entries.reduce((s, e) => s + e.debit_amount, 0));
    const totalCredits = roundMoney(entries.reduce((s, e) => s + e.credit_amount, 0));
    const opening = roundMoney(data.opening_balance);
    const closing = entries.length
      ? entries[entries.length - 1].running_balance
      : opening;

    return {
      customer: {
        id: Number(data.customer.id),
        customer_code: data.customer.customer_code,
        display_name: data.customer.display_name,
        phone: data.customer.phone ?? null,
        email: data.customer.email ?? null,
        credit_limit: roundMoney(data.customer.credit_limit),
        credit_days: Number(data.customer.credit_days || 0),
      },
      summary: {
        opening_balance: opening,
        total_debits: totalDebits,
        total_credits: totalCredits,
        closing_balance: roundMoney(closing),
        entry_count: entries.length,
      },
      items: entries,
    };
  }

  const totalDebits = roundMoney(data.summary?.total_debits);
  const totalCredits = roundMoney(data.summary?.total_credits);
  return {
    summary: {
      total_entries: Number(data.total || 0),
      total_debits: totalDebits,
      total_credits: totalCredits,
      net_balance_change: roundMoney(totalDebits - totalCredits),
    },
    items: data.entries.map((e) => ({
      id: Number(e.id),
      customer_id: Number(e.customer_id),
      customer_code: e.customer_code,
      display_name: e.display_name,
      transaction_no: e.transaction_no,
      transaction_date: toIsoString(e.transaction_date),
      transaction_type: e.transaction_type,
      reference_no: e.reference_no ?? null,
      debit_amount: roundMoney(e.debit_amount),
      credit_amount: roundMoney(e.credit_amount),
      description: e.description ?? null,
    })),
    meta: formatPaginationMeta(data.total, filters.page, filters.limit),
  };
};
