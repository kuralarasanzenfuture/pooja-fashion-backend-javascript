/**
 * Product Master: Product Discounts Utilities
 * Utility helpers for token-based multi-tenancy resolution,
 * tenant access assertions, and actor context extraction.
 */
import ForbiddenError from '../../../../shared/errors/ForbiddenError.js';

/**
 * Helper: Only 'superadmin' and platform 'admin' users who don't have a fixed company_id
 * are permitted to select or filter by any company.
 * Other users who have a company_id are strictly scoped to their assigned company.
 * @param {Object|null} user - Authenticated user payload from req.user
 * @returns {boolean}
 */
export const canUserSelectCompany = (user) => {
  if (!user || typeof user !== 'object') return false;
  const role = String(user.roleCode || user.role || '').toUpperCase();
  if (role === 'SUPERADMIN') return true;
  const hasComp = Boolean(user.companyId || user.company_id);
  return role === 'ADMIN' && !hasComp;
};

/**
 * Resolve effective company_id enforcing strict token-based user company isolation.
 * If user has a company_id in users table, they can ONLY access their company data.
 * @param {Object|null} user - req.user
 * @param {number|string|null} [requestedCompanyId=null] - Query, param, or body company_id
 * @returns {number|null}
 * @throws {ForbiddenError} If tenant user attempts to access another company
 */
export const resolveEffectiveCompanyId = (user, requestedCompanyId = null) => {
  const userCompId = user?.companyId || user?.company_id || null;
  const normalizedRequested =
    requestedCompanyId !== null && requestedCompanyId !== undefined && requestedCompanyId !== ''
      ? Number(requestedCompanyId)
      : null;

  if (canUserSelectCompany(user)) {
    if (normalizedRequested !== null && Number.isFinite(normalizedRequested)) {
      return normalizedRequested;
    }
    return userCompId ? Number(userCompId) : null;
  }

  if (userCompId) {
    if (
      normalizedRequested !== null &&
      Number.isFinite(normalizedRequested) &&
      normalizedRequested !== Number(userCompId)
    ) {
      throw new ForbiddenError('You do not have permission to access product discounts for another company');
    }
    return Number(userCompId);
  }

  return normalizedRequested !== null && Number.isFinite(normalizedRequested) ? normalizedRequested : null;
};

/**
 * Assert that the authenticated tenant user owns/matches the target entity's company_id.
 * @param {Object|null} user - req.user
 * @param {number|string|null} entityCompanyId - Company ID stored on target record
 * @throws {ForbiddenError} If tenant user attempts to access another company's record
 */
export const assertTenantAccess = (user, entityCompanyId) => {
  if (!user || typeof user !== 'object') return;
  if (canUserSelectCompany(user)) return;

  const userCompId = user.companyId || user.company_id || null;
  if (
    userCompId &&
    entityCompanyId !== null &&
    entityCompanyId !== undefined &&
    Number(entityCompanyId) !== Number(userCompId)
  ) {
    throw new ForbiddenError('You do not have permission to access product discounts for another company');
  }
};

/**
 * Resolve normalized actor context `{ user, userId }` from either req.user or scalar userId.
 * @param {Object|number|string|null} userOrId
 * @returns {{ user: Object|null, userId: number|null }}
 */
export const resolveActorContext = (userOrId = null) => {
  if (userOrId && typeof userOrId === 'object') {
    const rawId = userOrId.id ?? userOrId.userId ?? userOrId.user_id ?? null;
    const numericId = rawId !== null && rawId !== undefined ? Number(rawId) : null;
    return {
      user: userOrId,
      userId: numericId !== null && Number.isFinite(numericId) ? numericId : null,
    };
  }

  if (userOrId !== null && userOrId !== undefined && userOrId !== '') {
    const numericId = Number(userOrId);
    return {
      user: null,
      userId: Number.isFinite(numericId) ? numericId : null,
    };
  }

  return { user: null, userId: null };
};

export default {
  canUserSelectCompany,
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
};

