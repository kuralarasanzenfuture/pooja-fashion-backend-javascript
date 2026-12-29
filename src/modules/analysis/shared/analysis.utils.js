import {
  resolveActorContext,
  resolveEffectiveCompanyId,
  assertTenantAccess,
  formatDateOnly,
  toNumber,
  toIsoString,
} from '../../employeeManagement/shared/employeeManagement.utils.js';
import {
  DEFAULT_ANALYSIS_TIMEZONE,
  DEFAULT_ANALYSIS_DAYS,
} from './analysis.types.js';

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

export const roundRate = (val) => {
  const num = Number(val || 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
};

export const computePercentage = (part, total) => {
  const p = Number(part || 0);
  const t = Number(total || 0);
  if (!Number.isFinite(p) || !Number.isFinite(t) || t <= 0) return 0;
  return roundRate((p / t) * 100);
};

export const computeGrowthPercentage = (current, previous) => {
  const curr = Number(current || 0);
  const prev = Number(previous || 0);
  if (!Number.isFinite(curr) || !Number.isFinite(prev)) return 0;
  if (prev === 0) return curr > 0 ? 100 : curr < 0 ? -100 : 0;
  return roundRate(((curr - prev) / Math.abs(prev)) * 100);
};

export const getLocalTodayDate = (timeZone = DEFAULT_ANALYSIS_TIMEZONE) => {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
};

const addDaysToIsoDate = (isoDate, deltaDays) => {
  const [y, m, d] = String(isoDate).split('-').map(Number);
  const utc = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  utc.setUTCDate(utc.getUTCDate() + deltaDays);
  return utc.toISOString().slice(0, 10);
};

const diffDaysInclusive = (fromIso, toIso) => {
  const fromMs = Date.parse(`${fromIso}T00:00:00Z`);
  const toMs = Date.parse(`${toIso}T00:00:00Z`);
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) return DEFAULT_ANALYSIS_DAYS;
  return Math.max(1, Math.round((toMs - fromMs) / 86400000) + 1);
};

/**
 * Resolves current analysis date window AND matching immediately-preceding comparison window.
 */
export const resolveAnalysisWindow = (query = {}) => {
  const timeZone = query.timezone || DEFAULT_ANALYSIS_TIMEZONE;
  const days = Math.max(1, Number(query.days || DEFAULT_ANALYSIS_DAYS));

  const toDate = query.to_date || getLocalTodayDate(timeZone);
  const fromDate = query.from_date || addDaysToIsoDate(toDate, -(days - 1));
  const windowDays = diffDaysInclusive(fromDate, toDate);

  const prevToDate = addDaysToIsoDate(fromDate, -1);
  const prevFromDate = addDaysToIsoDate(prevToDate, -(windowDays - 1));

  return {
    from_date: fromDate,
    to_date: toDate,
    prev_from_date: prevFromDate,
    prev_to_date: prevToDate,
    window_days: windowDays,
  };
};

/**
 * Normalizes query filters + strict multi-tenant company/branch isolation for Analysis services.
 */
export const normalizeAnalysisFilter = (query = {}, user = null) => {
  const companyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const isSuperAdmin = user?.roleCode === 'SUPERADMIN' || user?.role === 'SUPERADMIN';
  const branchId =
    query.branch_id !== undefined && query.branch_id !== null
      ? Number(query.branch_id)
      : !isSuperAdmin && user?.branchId
        ? Number(user.branchId)
        : null;

  const limit = Math.min(200, Math.max(1, Number(query.limit) || 20));
  const page = Math.max(1, Number(query.page) || 1);
  const window = resolveAnalysisWindow(query);

  return {
    ...query,
    company_id: companyId,
    branch_id: branchId,
    timezone: query.timezone || DEFAULT_ANALYSIS_TIMEZONE,
    from_date: window.from_date,
    to_date: window.to_date,
    prev_from_date: window.prev_from_date,
    prev_to_date: window.prev_to_date,
    window_days: window.window_days,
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

/**
 * Classifies cumulative share % into Pareto ABC tier (A <= 80%, B <= 95%, C > 95%).
 */
export const classifyAbcTier = (cumulativeSharePct, itemRevenue = 0) => {
  if (Number(itemRevenue || 0) <= 0) return 'C';
  if (Number(cumulativeSharePct) <= 80) return 'A';
  if (Number(cumulativeSharePct) <= 95) return 'B';
  return 'C';
};

/**
 * Computes a weighted 0-100 supplier scorecard from quality acceptance, returns, and on-time rate.
 */
export const computeSupplierScore = ({
  acceptanceRatePct = 100,
  returnRatePct = 0,
  onTimeRatePct = 100,
} = {}) => {
  const acceptance = Math.min(100, Math.max(0, Number(acceptanceRatePct) || 0));
  const onTime = Math.min(100, Math.max(0, Number(onTimeRatePct) || 0));
  const retPenalty = Math.min(100, Math.max(0, Number(returnRatePct) || 0));
  // Weights: 45% GRN acceptance, 35% on-time delivery, 20% return-free rate
  const score = acceptance * 0.45 + onTime * 0.35 + (100 - retPenalty) * 0.2;
  return roundRate(Math.min(100, Math.max(0, score)));
};

export const buildMetricComparison = (current, previous, formatter = roundMoney) => {
  const currVal = formatter(current);
  const prevVal = formatter(previous);
  return {
    current: currVal,
    previous: prevVal,
    change_amount: formatter(currVal - prevVal),
    growth_percentage: computeGrowthPercentage(currVal, prevVal),
  };
};
