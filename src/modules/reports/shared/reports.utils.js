import {
  resolveActorContext,
  resolveEffectiveCompanyId,
  assertTenantAccess,
  formatDateOnly,
  toNumber,
  toIsoString,
} from '../../employeeManagement/shared/employeeManagement.utils.js';
import { DEFAULT_REPORT_TIMEZONE } from './reports.types.js';

export {
  resolveActorContext,
  resolveEffectiveCompanyId,
  assertTenantAccess,
  formatDateOnly,
  toNumber,
  toIsoString,
};

export const roundMoney = (val) => {
  const num = Number(val || 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
};

export const roundQty = (val) => {
  const num = Number(val || 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 1000) / 1000;
};

export const computePercentage = (part, total) => {
  const p = Number(part || 0);
  const t = Number(total || 0);
  if (!Number.isFinite(p) || !Number.isFinite(t) || t <= 0) return 0;
  return Math.round(((p / t) * 100 + Number.EPSILON) * 100) / 100;
};

/**
 * Resolve clean pagination + company/branch scope for repository SQL builders.
 */
export const normalizeReportFilter = (query = {}, user = null) => {
  const companyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const branchId =
    query.branch_id !== undefined && query.branch_id !== null
      ? Number(query.branch_id)
      : user?.roleCode !== 'SUPERADMIN' && user?.branchId
        ? Number(user.branchId)
        : null;

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(200, Math.max(1, Number(query.limit) || 50));

  return {
    ...query,
    company_id: companyId,
    branch_id: branchId,
    timezone: query.timezone || DEFAULT_REPORT_TIMEZONE,
    from_date: query.from_date || null,
    to_date: query.to_date || null,
    search: query.search ? String(query.search).trim() : null,
    page,
    limit,
    offset: (page - 1) * limit,
  };
};

export const buildScopeSql = (alias, filters = {}, startIdx = 1) => {
  const conditions = [];
  const values = [];
  let idx = startIdx;

  if (filters.company_id !== undefined && filters.company_id !== null) {
    conditions.push(`${alias}.company_id = $${idx++}`);
    values.push(filters.company_id);
  }
  if (filters.branch_id !== undefined && filters.branch_id !== null) {
    conditions.push(`${alias}.branch_id = $${idx++}`);
    values.push(filters.branch_id);
  }

  return {
    scopeSql: conditions.length ? conditions.join(' AND ') : '1=1',
    values,
    nextIdx: idx,
  };
};

const MONTH_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export const getMonthLabel = (monthNum) => MONTH_LABELS[Number(monthNum) - 1] || '';

export const getCurrentLocalDateStr = (timeZone = DEFAULT_REPORT_TIMEZONE) => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
};
