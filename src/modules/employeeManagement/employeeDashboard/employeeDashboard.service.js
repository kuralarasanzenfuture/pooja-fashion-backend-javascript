import { getDatabasePool } from '../../../database/connection.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import {
  resolveEffectiveCompanyId,
  verifyBranchInCompany,
  verifyDepartmentInCompany,
} from '../shared/employeeManagement.utils.js';
import { DEFAULT_EMPLOYEE_DASHBOARD_TIMEZONE } from './employeeDashboard.types.js';
import * as repo from './employeeDashboard.repository.js';
import {
  toAttendanceTrendDTO,
  toBranchBreakdownDTO,
  toDepartmentBreakdownDTO,
  toEmployeeDashboardSummaryDTO,
  toHrAlertsDTO,
  toShiftBreakdownDTO,
  toTodayLivePulseDTO,
} from './employeeDashboard.mapper.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const prepareFilters = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rawBranchId = query.branch_id || query.branchId;
  const rawDepartmentId = query.department_id || query.departmentId;
  const branchId = rawBranchId ? Number(rawBranchId) : null;
  const departmentId = rawDepartmentId ? Number(rawDepartmentId) : null;

  if (query.from_date && query.to_date && query.from_date > query.to_date) {
    throw new BadRequestError('from_date cannot be later than to_date');
  }

  const pool = getPool();
  if (branchId && effectiveCompanyId) {
    await verifyBranchInCompany(pool, branchId, effectiveCompanyId);
  }
  if (departmentId && effectiveCompanyId) {
    await verifyDepartmentInCompany(pool, departmentId, effectiveCompanyId);
  }

  return {
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
    ...(branchId ? { branch_id: branchId } : {}),
    ...(departmentId ? { department_id: departmentId } : {}),
    from_date: query.from_date || null,
    to_date: query.to_date || null,
    as_of_date: query.as_of_date || null,
    timezone: query.timezone || DEFAULT_EMPLOYEE_DASHBOARD_TIMEZONE,
    days: query.days ? Number(query.days) : 30,
    limit: query.limit ? Number(query.limit) : 10,
  };
};

export const getEmployeeDashboardSummary = async (query = {}, user = null) => {
  const filters = await prepareFilters(query, user);
  const [workforceRow, todayRow, periodRow, payrollRow, docsRow] = await Promise.all([
    repo.fetchWorkforceSummaryRow(filters),
    repo.fetchTodayAttendanceSnapshotRow(filters),
    repo.fetchPeriodAttendanceMetricsRow(filters),
    repo.fetchPayrollSnapshotRow(filters),
    repo.fetchDocumentComplianceRow(filters),
  ]);

  return toEmployeeDashboardSummaryDTO({
    workforceRow,
    todayRow,
    periodRow,
    payrollRow,
    docsRow,
  });
};

export const getAttendanceTrendChart = async (query = {}, user = null) => {
  const filters = await prepareFilters(query, user);
  const rows = await repo.fetchDailyAttendanceTrend(filters);
  return {
    days: filters.days,
    timezone: filters.timezone,
    trend: toAttendanceTrendDTO(rows),
  };
};

export const getDepartmentsBreakdown = async (query = {}, user = null) => {
  const filters = await prepareFilters(query, user);
  const rows = await repo.fetchDepartmentBreakdown(filters);
  return { departments: toDepartmentBreakdownDTO(rows) };
};

export const getBranchesBreakdown = async (query = {}, user = null) => {
  const filters = await prepareFilters(query, user);
  const rows = await repo.fetchBranchBreakdown(filters);
  return { branches: toBranchBreakdownDTO(rows) };
};

export const getShiftsBreakdown = async (query = {}, user = null) => {
  const filters = await prepareFilters(query, user);
  const rows = await repo.fetchShiftBreakdown(filters);
  return { shifts: toShiftBreakdownDTO(rows) };
};

export const getHrAlertsAndPulse = async (query = {}, user = null) => {
  const filters = await prepareFilters(query, user);
  const [pulseRaw, alertsRaw] = await Promise.all([
    repo.fetchTodayLivePulse(filters),
    repo.fetchHrAlerts(filters),
  ]);

  return {
    live_pulse: toTodayLivePulseDTO(pulseRaw, filters.timezone),
    alerts: toHrAlertsDTO(alertsRaw),
  };
};

export const getEmployeeDashboardOverview = async (query = {}, user = null) => {
  const filters = await prepareFilters(query, user);
  const [
    workforceRow,
    todayRow,
    periodRow,
    payrollRow,
    docsRow,
    trendRows,
    deptRows,
    branchRows,
    shiftRows,
    pulseRaw,
    alertsRaw,
  ] = await Promise.all([
    repo.fetchWorkforceSummaryRow(filters),
    repo.fetchTodayAttendanceSnapshotRow(filters),
    repo.fetchPeriodAttendanceMetricsRow(filters),
    repo.fetchPayrollSnapshotRow(filters),
    repo.fetchDocumentComplianceRow(filters),
    repo.fetchDailyAttendanceTrend(filters),
    repo.fetchDepartmentBreakdown(filters),
    repo.fetchBranchBreakdown(filters),
    repo.fetchShiftBreakdown(filters),
    repo.fetchTodayLivePulse(filters),
    repo.fetchHrAlerts(filters),
  ]);

  return {
    filters: {
      company_id: filters.company_id !== undefined ? String(filters.company_id) : null,
      branch_id: filters.branch_id !== undefined ? String(filters.branch_id) : null,
      department_id: filters.department_id !== undefined ? String(filters.department_id) : null,
      from_date: filters.from_date,
      to_date: filters.to_date,
      as_of_date: filters.as_of_date,
      timezone: filters.timezone,
      days: filters.days,
    },
    kpis: toEmployeeDashboardSummaryDTO({
      workforceRow,
      todayRow,
      periodRow,
      payrollRow,
      docsRow,
    }),
    charts: {
      attendance_trend: toAttendanceTrendDTO(trendRows),
      departments_breakdown: toDepartmentBreakdownDTO(deptRows),
      branches_breakdown: toBranchBreakdownDTO(branchRows),
      shifts_breakdown: toShiftBreakdownDTO(shiftRows),
    },
    live_pulse: toTodayLivePulseDTO(pulseRaw, filters.timezone),
    alerts: toHrAlertsDTO(alertsRaw),
  };
};
