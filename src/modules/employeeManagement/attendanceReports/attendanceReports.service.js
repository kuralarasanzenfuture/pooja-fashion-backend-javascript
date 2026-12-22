import { getDatabasePool } from '../../../database/connection.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import {
  resolveEffectiveCompanyId,
  verifyBranchInCompany,
  verifyDepartmentInCompany,
} from '../shared/employeeManagement.utils.js';
import { DEFAULT_REPORT_TIMEZONE } from './attendanceReports.types.js';
import * as repo from './attendanceReports.repository.js';
import {
  toDailyRegisterRowsDTO,
  toDepartmentBranchSummaryDTO,
  toEmployeeSummaryReportRowsDTO,
  toMonthlyMusterSheetDTO,
  toPunchExceptionsDTO,
  toReportSummaryDTO,
} from './attendanceReports.mapper.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const prepareReportFilters = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rawBranchId = query.branch_id || query.branchId;
  const rawDepartmentId = query.department_id || query.departmentId;
  const rawDesignationId = query.designation_id || query.designationId;
  const rawShiftId = query.shift_id || query.shiftId;
  const rawEmployeeId = query.employee_id || query.employeeId;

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
    ...(rawDesignationId ? { designation_id: Number(rawDesignationId) } : {}),
    ...(rawShiftId ? { shift_id: Number(rawShiftId) } : {}),
    ...(rawEmployeeId ? { employee_id: Number(rawEmployeeId) } : {}),
    employment_status: query.employment_status || null,
    attendance_status: query.attendance_status || null,
    attendance_source: query.attendance_source || null,
    exception_type: query.exception_type || 'all',
    from_date: query.from_date || null,
    to_date: query.to_date || null,
    as_of_date: query.as_of_date || null,
    year: query.year ? Number(query.year) : undefined,
    month: query.month ? Number(query.month) : undefined,
    timezone: query.timezone || DEFAULT_REPORT_TIMEZONE,
    search: query.search || null,
    page: query.page ? Number(query.page) : 1,
    limit: query.limit ? Number(query.limit) : 25,
    sort_by: query.sort_by || query.sortBy || undefined,
    sort_order: query.sort_order || query.sortOrder || undefined,
  };
};

export const getAttendanceReportSummary = async (query = {}, user = null) => {
  const filters = await prepareReportFilters(query, user);
  const row = await repo.fetchReportSummaryRow(filters);
  return toReportSummaryDTO(row);
};

export const getEmployeeSummaryReport = async (query = {}, user = null) => {
  const filters = await prepareReportFilters(query, user);
  const { rows, total, page, limit } = await repo.fetchEmployeeSummaryReport(filters);
  return {
    employees: toEmployeeSummaryReportRowsDTO(rows),
    pagination: formatPaginationMeta(total, page, limit),
  };
};

export const getDailyRegisterReport = async (query = {}, user = null) => {
  const filters = await prepareReportFilters(query, user);
  const { rows, total, page, limit } = await repo.fetchDailyRegisterReport(filters);
  return {
    records: toDailyRegisterRowsDTO(rows, filters.timezone),
    pagination: formatPaginationMeta(total, page, limit),
  };
};

export const getLateOvertimeReport = async (query = {}, user = null) => {
  const filters = await prepareReportFilters(query, user);
  const { rows, total, page, limit } = await repo.fetchLateOvertimeReport(filters);
  return {
    exception_type: filters.exception_type,
    records: toDailyRegisterRowsDTO(rows, filters.timezone),
    pagination: formatPaginationMeta(total, page, limit),
  };
};

export const getDepartmentAndBranchReport = async (query = {}, user = null) => {
  const filters = await prepareReportFilters(query, user);
  const data = await repo.fetchDepartmentAndBranchSummary(filters);
  return toDepartmentBranchSummaryDTO(data);
};

export const getMonthlyMusterSheetReport = async (query = {}, user = null) => {
  const filters = await prepareReportFilters(query, user);
  const data = await repo.fetchMonthlyMusterSheet(filters);
  return toMonthlyMusterSheetDTO(data);
};

export const getPunchExceptionsReport = async (query = {}, user = null) => {
  const filters = await prepareReportFilters(query, user);
  const { sourceSummary, missingCheckouts, total, page, limit } =
    await repo.fetchPunchExceptionsReport(filters);
  return {
    ...toPunchExceptionsDTO({ sourceSummary, missingCheckouts }, filters.timezone),
    pagination: formatPaginationMeta(total, page, limit),
  };
};
