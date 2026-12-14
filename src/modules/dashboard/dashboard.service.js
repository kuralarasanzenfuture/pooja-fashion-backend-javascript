import { getDatabasePool } from '../../database/connection.js';
import * as dashboardRepo from './dashboard.repository.js';
import {
  toDashboardSummaryDTO,
  toDailySalesTrendDTO,
  toMonthlyComparisonDTO,
  toSalesByPaymentMethodDTO,
  toSalesByCategoryDTO,
} from './dashboard.mapper.js';
import {
  resolveEffectiveCompanyId,
  verifyBranchBelongsToCompany,
} from '../POS/shared/pos.utils.js';
import BadRequestError from '../../shared/errors/BadRequestError.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const prepareDashboardFilters = async (query = {}, user = null) => {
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
    timezone: query.timezone || 'Asia/Kolkata',
    days: query.days ? Number(query.days) : 30,
    year: query.year ? Number(query.year) : undefined,
    include_empty: query.include_empty ?? query.include_empty_categories ?? 'false',
    limit: query.limit ? Number(query.limit) : 20,
  };
};

export const getDashboardSummary = async (query = {}, user = null) => {
  const filters = await prepareDashboardFilters(query, user);
  const [salesRow, returnsRow, heldRow] = await Promise.all([
    dashboardRepo.fetchSalesSummaryRow(filters),
    dashboardRepo.fetchReturnsSummaryRow(filters),
    dashboardRepo.fetchHeldBillsCountRow(filters),
  ]);
  return toDashboardSummaryDTO(salesRow, returnsRow, heldRow);
};

export const getDailySalesTrend = async (query = {}, user = null) => {
  const filters = await prepareDashboardFilters(query, user);
  const rows = await dashboardRepo.fetchDailySalesTrend(filters);
  return {
    days: filters.days,
    timezone: filters.timezone,
    trend: toDailySalesTrendDTO(rows),
  };
};

export const getMonthlySalesComparison = async (query = {}, user = null) => {
  const filters = await prepareDashboardFilters(query, user);
  const { targetYear, rows } = await dashboardRepo.fetchMonthlySalesComparison(filters);
  return toMonthlyComparisonDTO(rows, targetYear);
};

export const getSalesByPaymentMethod = async (query = {}, user = null) => {
  const filters = await prepareDashboardFilters(query, user);
  const rows = await dashboardRepo.fetchSalesByPaymentMethod(filters);
  return toSalesByPaymentMethodDTO(rows);
};

export const getSalesByCategory = async (query = {}, user = null) => {
  const filters = await prepareDashboardFilters(query, user);
  const rows = await dashboardRepo.fetchSalesByCategory(filters);
  return toSalesByCategoryDTO(rows);
};

export const getDashboardOverview = async (query = {}, user = null) => {
  const filters = await prepareDashboardFilters(query, user);
  const [salesRow, returnsRow, heldRow, dailyRows, monthlyRes, paymentRows, categoryRows] =
    await Promise.all([
      dashboardRepo.fetchSalesSummaryRow(filters),
      dashboardRepo.fetchReturnsSummaryRow(filters),
      dashboardRepo.fetchHeldBillsCountRow(filters),
      dashboardRepo.fetchDailySalesTrend(filters),
      dashboardRepo.fetchMonthlySalesComparison(filters),
      dashboardRepo.fetchSalesByPaymentMethod(filters),
      dashboardRepo.fetchSalesByCategory(filters),
    ]);

  return {
    filters: {
      company_id: filters.company_id !== undefined ? String(filters.company_id) : null,
      branch_id: filters.branch_id !== undefined ? String(filters.branch_id) : null,
      from_date: filters.from_date,
      to_date: filters.to_date,
      as_of_date: filters.as_of_date,
      timezone: filters.timezone,
    },
    kpis: toDashboardSummaryDTO(salesRow, returnsRow, heldRow),
    charts: {
      daily_sales_trend: toDailySalesTrendDTO(dailyRows),
      monthly_sales_comparison: toMonthlyComparisonDTO(monthlyRes.rows, monthlyRes.targetYear),
      sales_by_payment_method: toSalesByPaymentMethodDTO(paymentRows),
      sales_by_category: toSalesByCategoryDTO(categoryRows),
    },
  };
};
