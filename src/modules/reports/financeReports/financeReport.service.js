import * as repo from './financeReport.repository.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import {
  normalizeReportFilter,
  roundMoney,
  computePercentage,
  formatDateOnly,
  toIsoString,
} from '../shared/reports.utils.js';

export const getIncomeReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { summary, rows } = await repo.fetchIncomeReport(filters);

  const grossBilled = roundMoney(summary.gross_sales_billed);
  const taxableRevenue = roundMoney(summary.taxable_sales_revenue);
  const returns = roundMoney(summary.sales_returns_amount);
  const posCollections = roundMoney(summary.pos_payment_collections);
  const creditCollections = roundMoney(summary.customer_receipt_collections);
  const totalCollections = roundMoney(posCollections + creditCollections);

  return {
    summary: {
      gross_sales_billed: grossBilled,
      taxable_sales_revenue: taxableRevenue,
      sales_returns_amount: returns,
      net_billed_income: roundMoney(grossBilled - returns),
      pos_payment_collections: posCollections,
      customer_receipt_collections: creditCollections,
      total_collections: totalCollections,
      net_cash_collected: roundMoney(totalCollections - returns),
    },
    items: rows.map((r) => ({
      date: formatDateOnly(r.report_date),
      sales_billed: roundMoney(r.sales_billed),
      immediate_collections: roundMoney(r.immediate_collections),
      credit_collections: roundMoney(r.credit_collections),
      returns_amount: roundMoney(r.returns_amount),
      total_cash_bank_inflow: roundMoney(r.total_cash_bank_inflow),
    })),
    meta: formatPaginationMeta(rows.length, filters.page, filters.limit),
  };
};

export const getExpenseReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { summary, payroll, rows } = await repo.fetchExpenseReport(filters);

  const totalPurchasesBilled = roundMoney(summary.total_purchases_billed);
  const purchaseFreight = roundMoney(summary.purchase_freight_and_charges);
  const purchaseReturnsCredit = roundMoney(summary.purchase_returns_credit);
  const supplierPayments = roundMoney(summary.supplier_payments_disbursed);
  const payrollNet = roundMoney(payroll.active_monthly_payroll_net);
  const payrollGross = roundMoney(payroll.active_monthly_payroll_gross);

  return {
    summary: {
      total_purchases_billed: totalPurchasesBilled,
      purchase_freight_and_charges: purchaseFreight,
      purchase_returns_credit: purchaseReturnsCredit,
      net_purchases_cost: roundMoney(totalPurchasesBilled - purchaseReturnsCredit),
      supplier_payments_disbursed: supplierPayments,
      active_salaried_employees: Number(payroll.active_salaried_employees || 0),
      active_monthly_payroll_gross: payrollGross,
      active_monthly_payroll_net: payrollNet,
      total_recorded_outflows: roundMoney(supplierPayments + payrollNet),
    },
    items: rows.map((r) => ({
      date: formatDateOnly(r.expense_date),
      category: r.category,
      reference_no: r.reference_no,
      payment_method: r.payment_method,
      party_name: r.party_name,
      amount: roundMoney(r.amount),
      description: r.description,
    })),
    meta: formatPaginationMeta(rows.length, filters.page, filters.limit),
  };
};

export const getCashReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { summary, sessions, rows } = await repo.fetchCashReport(filters);

  const cashSales = roundMoney(summary.cash_sales_inflow);
  const cashReceipts = roundMoney(summary.cash_receipts_inflow);
  const cashRefunds = roundMoney(summary.cash_refunds_outflow);
  const cashSupplier = roundMoney(summary.cash_supplier_outflow);
  const totalInflow = roundMoney(cashSales + cashReceipts);
  const totalOutflow = roundMoney(cashRefunds + cashSupplier);

  return {
    summary: {
      cash_sales_inflow: cashSales,
      cash_receipts_inflow: cashReceipts,
      total_cash_inflow: totalInflow,
      cash_refunds_outflow: cashRefunds,
      cash_supplier_outflow: cashSupplier,
      total_cash_outflow: totalOutflow,
      net_cash_flow: roundMoney(totalInflow - totalOutflow),
    },
    register_sessions: sessions.map((s) => ({
      id: Number(s.id),
      session_number: s.session_number,
      register_code: s.register_code,
      register_name: s.register_name,
      branch_name: s.branch_name,
      cashier_username: s.cashier_username ?? null,
      opened_at: toIsoString(s.opened_at),
      closed_at: toIsoString(s.closed_at),
      opening_cash: roundMoney(s.opening_cash),
      expected_cash: roundMoney(s.expected_cash),
      actual_cash: s.actual_cash !== null ? roundMoney(s.actual_cash) : null,
      cash_difference: s.cash_difference !== null ? roundMoney(s.cash_difference) : null,
      status: s.status,
    })),
    items: rows.map((r) => ({
      transaction_date: toIsoString(r.txn_date),
      direction: r.direction,
      source_type: r.source_type,
      reference_no: r.reference_no,
      amount: roundMoney(r.amount),
      notes: r.notes,
    })),
    meta: formatPaginationMeta(rows.length, filters.page, filters.limit),
  };
};

export const getBankReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { accounts, summary, rows } = await repo.fetchBankReport(filters);

  const bankSales = roundMoney(summary.bank_sales_inflow);
  const bankReceipts = roundMoney(summary.bank_receipts_inflow);
  const bankRefunds = roundMoney(summary.bank_refunds_outflow);
  const bankSupplier = roundMoney(summary.bank_supplier_outflow);
  const totalInflow = roundMoney(bankSales + bankReceipts);
  const totalOutflow = roundMoney(bankRefunds + bankSupplier);
  const totalBalance = roundMoney(
    accounts.reduce((s, a) => s + Number(a.current_balance || 0), 0)
  );

  return {
    summary: {
      active_bank_accounts: accounts.length,
      total_current_bank_balance: totalBalance,
      bank_sales_inflow: bankSales,
      bank_receipts_inflow: bankReceipts,
      total_bank_inflow: totalInflow,
      bank_refunds_outflow: bankRefunds,
      bank_supplier_outflow: bankSupplier,
      total_bank_outflow: totalOutflow,
      net_bank_flow: roundMoney(totalInflow - totalOutflow),
    },
    accounts: accounts.map((a) => ({
      id: Number(a.id),
      bank_code: a.bank_code,
      bank_name: a.bank_name,
      account_name: a.account_name,
      account_number: a.account_number,
      account_type: a.account_type,
      branch_name: a.branch_name ?? null,
      ifsc_code: a.ifsc_code ?? null,
      opening_balance: roundMoney(a.opening_balance),
      current_balance: roundMoney(a.current_balance),
      is_primary: Boolean(a.is_primary),
    })),
    items: rows.map((r) => ({
      transaction_date: toIsoString(r.txn_date),
      direction: r.direction,
      source_type: r.source_type,
      payment_method: r.payment_method,
      reference_no: r.reference_no,
      bank_reference: r.bank_reference ?? null,
      bank_account_name: r.bank_account_name ?? null,
      amount: roundMoney(r.amount),
    })),
    meta: formatPaginationMeta(rows.length, filters.page, filters.limit),
  };
};

export const getProfitAndLossReport = async (query = {}, user = null) => {
  const filters = normalizeReportFilter(query, user);
  const { summary, monthlyTrend } = await repo.fetchProfitAndLossReport(filters);

  const grossSales = roundMoney(summary.gross_sales);
  const salesDiscounts = roundMoney(summary.sales_discounts);
  const salesTax = roundMoney(summary.sales_tax);
  const salesTaxable = roundMoney(summary.sales_taxable);
  const returnsTaxable = roundMoney(summary.returns_taxable);
  const netSalesRevenue = roundMoney(salesTaxable - returnsTaxable);

  const grossCogs = roundMoney(summary.gross_cogs);
  const returnedCogs = roundMoney(summary.returned_cogs);
  const netCogs = roundMoney(Math.max(0, grossCogs - returnedCogs));

  const grossProfit = roundMoney(netSalesRevenue - netCogs);
  const freightAndCharges = roundMoney(summary.freight_and_other_charges);
  const netProfit = roundMoney(grossProfit - freightAndCharges);

  return {
    summary: {
      gross_sales_incl_tax: grossSales,
      sales_discounts: salesDiscounts,
      sales_tax_collected: salesTax,
      sales_taxable_revenue: salesTaxable,
      returns_taxable: returnsTaxable,
      net_sales_revenue: netSalesRevenue,
      gross_cogs: grossCogs,
      returned_cogs: returnedCogs,
      net_cogs: netCogs,
      gross_profit: grossProfit,
      gross_margin_percentage: computePercentage(grossProfit, netSalesRevenue),
      direct_operating_expenses: freightAndCharges,
      purchases_taxable_in_period: roundMoney(summary.purchases_taxable),
      purchase_returns_taxable_in_period: roundMoney(summary.purchase_returns_taxable),
      net_profit: netProfit,
      net_margin_percentage: computePercentage(netProfit, netSalesRevenue),
    },
    monthly_trend: monthlyTrend.map((m) => {
      const rev = roundMoney(m.net_sales_revenue);
      const gp = roundMoney(m.gross_profit);
      return {
        month_key: m.month_key,
        invoice_count: Number(m.invoice_count || 0),
        net_sales_revenue: rev,
        cogs_amount: roundMoney(m.cogs_amount),
        gross_profit: gp,
        gross_margin_percentage: computePercentage(gp, rev),
      };
    }),
  };
};
