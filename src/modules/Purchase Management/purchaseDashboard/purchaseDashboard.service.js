import { getDatabasePool } from '../../../database/connection.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import {
  resolveEffectiveCompanyId,
  verifyBranchBelongsToCompany,
} from '../shared/purchaseManagement.utils.js';
import { DEFAULT_PURCHASE_DASHBOARD_TIMEZONE } from './purchaseDashboard.types.js';
import * as repo from './purchaseDashboard.repository.js';
import {
  toDailyPurchaseTrendDTO,
  toMostPurchasedProductsDTO,
  toOverdueInvoicesDTO,
  toPurchaseDashboardSummaryDTO,
  toSupplierAdvancePaymentsDTO,
  toSupplierOutstandingListDTO,
  toSupplierPaymentHistoryDTO,
  toSupplierWiseReturnsDTO,
  toTopSuppliersDTO,
} from './purchaseDashboard.mapper.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const preparePurchaseDashboardFilters = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rawBranchId = query.branch_id || query.branchId;
  const branchId = rawBranchId ? Number(rawBranchId) : null;

  if (query.from_date && query.to_date && query.from_date > query.to_date) {
    throw new BadRequestError('from_date cannot be later than to_date');
  }

  if (branchId && effectiveCompanyId) {
    await verifyBranchBelongsToCompany(getPool(), branchId, effectiveCompanyId);
  }

  return {
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
    ...(branchId ? { branch_id: branchId } : {}),
    from_date: query.from_date || null,
    to_date: query.to_date || null,
    as_of_date: query.as_of_date || null,
    timezone: query.timezone || DEFAULT_PURCHASE_DASHBOARD_TIMEZONE,
    days: query.days ? Number(query.days) : 30,
    limit: query.limit ? Number(query.limit) : 10,
  };
};

export const getPurchaseDashboardSummary = async (query = {}, user = null) => {
  const filters = await preparePurchaseDashboardFilters(query, user);
  const [
    purchaseRow,
    poRow,
    pendingRow,
    ledgerRow,
    stockRow,
    returnsRow,
    supplierCountsRow,
    outstandingTopRows,
    advancesRes,
    paymentRes,
  ] = await Promise.all([
    repo.fetchPurchaseSummaryRow(filters),
    repo.fetchPurchaseOrderSnapshotRow(filters),
    repo.fetchPendingAndOverdueSummaryRow(filters),
    repo.fetchSupplierLedgerOverviewRow(filters),
    repo.fetchStockReceivedSummaryRow(filters),
    repo.fetchPurchaseReturnsSummaryRow(filters),
    repo.fetchSupplierCountsRow(filters),
    repo.fetchSupplierOutstandingList({ ...filters, limit: 1 }),
    repo.fetchSupplierAdvancePayments({ ...filters, limit: 1 }),
    repo.fetchSupplierPaymentHistory({ ...filters, limit: 1 }),
  ]);

  return toPurchaseDashboardSummaryDTO({
    purchaseRow,
    poRow,
    pendingRow,
    ledgerRow,
    stockRow,
    returnsRow,
    supplierCountsRow,
    advanceSummaryRow: advancesRes.summary,
    paymentSummaryRow: paymentRes.summary,
    highestOutstandingSupplier: outstandingTopRows[0] || null,
  });
};

export const getOverduePurchaseInvoices = async (query = {}, user = null) => {
  const filters = await preparePurchaseDashboardFilters(query, user);
  const rows = await repo.fetchOverduePurchaseInvoices({
    ...filters,
    limit: query.limit ? Number(query.limit) : 20,
  });
  return { overdue_invoices: toOverdueInvoicesDTO(rows) };
};

export const getMostPurchasedProducts = async (query = {}, user = null) => {
  const filters = await preparePurchaseDashboardFilters(query, user);
  const rows = await repo.fetchMostPurchasedProducts(filters);
  return { most_purchased_products: toMostPurchasedProductsDTO(rows) };
};

export const getTopSuppliersByPurchaseValue = async (query = {}, user = null) => {
  const filters = await preparePurchaseDashboardFilters(query, user);
  const rows = await repo.fetchTopSuppliersByPurchaseValue({
    ...filters,
    limit: query.limit ? Number(query.limit) : 10,
  });
  return { top_suppliers: toTopSuppliersDTO(rows) };
};

export const getSupplierOutstanding = async (query = {}, user = null) => {
  const filters = await preparePurchaseDashboardFilters(query, user);
  const rows = await repo.fetchSupplierOutstandingList({
    ...filters,
    limit: query.limit ? Number(query.limit) : 20,
  });
  return {
    highest_outstanding_supplier: rows[0] ? toSupplierOutstandingListDTO([rows[0]])[0] : null,
    supplier_outstanding: toSupplierOutstandingListDTO(rows),
  };
};

export const getSupplierAdvancePayments = async (query = {}, user = null) => {
  const filters = await preparePurchaseDashboardFilters(query, user);
  const [advRes, ledgerAdvances] = await Promise.all([
    repo.fetchSupplierAdvancePayments({
      ...filters,
      limit: query.limit ? Number(query.limit) : 20,
    }),
    repo.fetchSupplierAdvanceLedgerSuppliers({
      ...filters,
      limit: query.limit ? Number(query.limit) : 20,
    }),
  ]);
  return {
    summary: advRes.summary,
    ...toSupplierAdvancePaymentsDTO({
      vouchers: advRes.rows,
      ledgerAdvances,
    }),
  };
};

export const getSupplierPaymentHistory = async (query = {}, user = null) => {
  const filters = await preparePurchaseDashboardFilters(query, user);
  const payRes = await repo.fetchSupplierPaymentHistory({
    ...filters,
    limit: query.limit ? Number(query.limit) : 20,
  });
  return {
    summary: payRes.summary,
    payment_history: toSupplierPaymentHistoryDTO(payRes.rows),
  };
};

export const getSupplierWiseReturns = async (query = {}, user = null) => {
  const filters = await preparePurchaseDashboardFilters(query, user);
  const rows = await repo.fetchSupplierWisePurchaseReturns({
    ...filters,
    limit: query.limit ? Number(query.limit) : 20,
  });
  return { supplier_returns: toSupplierWiseReturnsDTO(rows) };
};

export const getPurchaseDashboardOverview = async (query = {}, user = null) => {
  const filters = await preparePurchaseDashboardFilters(query, user);
  const listLimit = Math.max(filters.limit, 15);

  const [
    purchaseRow,
    poRow,
    pendingRow,
    ledgerRow,
    stockRow,
    returnsRow,
    supplierCountsRow,
    overdueRows,
    mostPurchasedRows,
    topSupplierRows,
    supplierOutstandingRows,
    advancesRes,
    advanceLedgerRows,
    paymentHistoryRes,
    supplierReturnRows,
    dailyTrendRows,
  ] = await Promise.all([
    repo.fetchPurchaseSummaryRow(filters),
    repo.fetchPurchaseOrderSnapshotRow(filters),
    repo.fetchPendingAndOverdueSummaryRow(filters),
    repo.fetchSupplierLedgerOverviewRow(filters),
    repo.fetchStockReceivedSummaryRow(filters),
    repo.fetchPurchaseReturnsSummaryRow(filters),
    repo.fetchSupplierCountsRow(filters),
    repo.fetchOverduePurchaseInvoices({ ...filters, limit: Math.max(listLimit, 20) }),
    repo.fetchMostPurchasedProducts({ ...filters, limit: filters.limit }),
    repo.fetchTopSuppliersByPurchaseValue({ ...filters, limit: 10 }),
    repo.fetchSupplierOutstandingList({ ...filters, limit: listLimit }),
    repo.fetchSupplierAdvancePayments({ ...filters, limit: listLimit }),
    repo.fetchSupplierAdvanceLedgerSuppliers({ ...filters, limit: listLimit }),
    repo.fetchSupplierPaymentHistory({ ...filters, limit: listLimit }),
    repo.fetchSupplierWisePurchaseReturns({ ...filters, limit: listLimit }),
    repo.fetchDailyPurchaseTrend(filters),
  ]);

  const kpis = toPurchaseDashboardSummaryDTO({
    purchaseRow,
    poRow,
    pendingRow,
    ledgerRow,
    stockRow,
    returnsRow,
    supplierCountsRow,
    advanceSummaryRow: advancesRes.summary,
    paymentSummaryRow: paymentHistoryRes.summary,
    highestOutstandingSupplier: supplierOutstandingRows[0] || null,
  });

  const advancePayments = toSupplierAdvancePaymentsDTO({
    vouchers: advancesRes.rows,
    ledgerAdvances: advanceLedgerRows,
  });

  return {
    filters: {
      company_id: filters.company_id !== undefined ? String(filters.company_id) : null,
      branch_id: filters.branch_id !== undefined ? String(filters.branch_id) : null,
      from_date: filters.from_date,
      to_date: filters.to_date,
      as_of_date: filters.as_of_date,
      timezone: filters.timezone,
      days: filters.days,
    },
    kpis,
    charts: {
      daily_purchase_trend: toDailyPurchaseTrendDTO(dailyTrendRows),
    },
    overdue_invoices: toOverdueInvoicesDTO(overdueRows),
    most_purchased_products: toMostPurchasedProductsDTO(mostPurchasedRows),
    top_suppliers: toTopSuppliersDTO(topSupplierRows),
    supplier_outstanding: toSupplierOutstandingListDTO(supplierOutstandingRows),
    supplier_advance_payments: advancePayments.unallocated_payments,
    supplier_advance_balances: advancePayments.advance_balance_suppliers,
    supplier_payment_history: toSupplierPaymentHistoryDTO(paymentHistoryRes.rows),
    supplier_returns: toSupplierWiseReturnsDTO(supplierReturnRows),
  };
};
