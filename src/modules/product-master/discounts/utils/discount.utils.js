/**
 * Product Master: Discounts Utilities
 * Utility functions for discount code derivation, slug formatting,
 * and token-based multi-tenancy resolution.
 */
import ForbiddenError from '../../../../shared/errors/ForbiddenError.js';
import { toSlug as sharedToSlug } from '../../../../shared/utils/file.js';

export const toSlug = sharedToSlug;

/**
 * Generate standard uppercase discount code from name or discount parameters
 * E.g., "Festive Special 25%" -> "FESTIVE_SPECIAL_25"
 * @param {string} name
 * @param {string} [discountType]
 * @param {number|string} [discountValue]
 * @returns {string}
 */
export const generateDiscountCode = (name, discountType = null, discountValue = null) => {
  if (name && typeof name === 'string') {
    const cleaned = name
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 50);
    if (cleaned) return cleaned;
  }

  if (discountValue !== null && discountValue !== undefined && discountValue !== '') {
    const numericVal = Number(discountValue);
    if (!Number.isNaN(numericVal)) {
      const normalizedType = String(discountType || '').toUpperCase();
      if (normalizedType === 'FIXED_AMOUNT') {
        return `FLAT_${numericVal}`.replace(/[^A-Z0-9_]/g, '_').slice(0, 50);
      }
      return `DISC_${numericVal}`.replace(/[^A-Z0-9_]/g, '_').slice(0, 50);
    }
  }

  return '';
};

/**
 * Compute dynamic campaign status based on active flag and date window (start_at / end_at)
 * @param {Object} row
 * @param {Date|string|number} [asOf=Date.now()]
 * @returns {'ACTIVE'|'UPCOMING'|'EXPIRED'|'INACTIVE'}
 */
export const computeCampaignStatus = (row, asOf = Date.now()) => {
  if (!row || !row.is_active) {
    return 'INACTIVE';
  }

  const refTime = asOf instanceof Date ? asOf.getTime() : typeof asOf === 'number' ? asOf : new Date(asOf).getTime();

  if (row.start_at) {
    const startTime = new Date(row.start_at).getTime();
    if (!Number.isNaN(startTime) && startTime > refTime) {
      return 'UPCOMING';
    }
  }

  if (row.end_at) {
    const endTime = new Date(row.end_at).getTime();
    if (!Number.isNaN(endTime) && endTime < refTime) {
      return 'EXPIRED';
    }
  }

  return 'ACTIVE';
};

/**
 * Helper: Only 'superadmin' and platform 'admin' users who don't have a fixed company_id
 * are permitted to select or filter by any company.
 * Other users who have a company_id are strictly scoped to their assigned company.
 * @param {Object} user - Authenticated user payload from req.user
 * @returns {boolean}
 */
export const canUserSelectCompany = (user) => {
  if (!user) return false;
  const role = String(user.roleCode || user.role || '').toUpperCase();
  if (role === 'SUPERADMIN') return true;
  const hasComp = Boolean(user.companyId || user.company_id);
  return role === 'ADMIN' && !hasComp;
};

/**
 * Resolve effective company_id enforcing strict token-based user company isolation.
 * If user has a company_id in users table, they can ONLY access their company data.
 * @param {Object} user - req.user
 * @param {number|string} [requestedCompanyId=null] - Query or body company_id
 * @returns {number|null}
 * @throws {ForbiddenError} If tenant user attempts to access another company
 */
export const resolveEffectiveCompanyId = (user, requestedCompanyId = null) => {
  const userCompId = user?.companyId || user?.company_id || null;

  if (canUserSelectCompany(user)) {
    if (requestedCompanyId) return Number(requestedCompanyId);
    return userCompId ? Number(userCompId) : null;
  }

  if (userCompId) {
    if (requestedCompanyId && Number(requestedCompanyId) !== Number(userCompId)) {
      throw new ForbiddenError('You do not have permission to access discounts for another company');
    }
    return Number(userCompId);
  }

  return requestedCompanyId ? Number(requestedCompanyId) : null;
};

export default {
  toSlug,
  generateDiscountCode,
  computeCampaignStatus,
  canUserSelectCompany,
  resolveEffectiveCompanyId,
};
