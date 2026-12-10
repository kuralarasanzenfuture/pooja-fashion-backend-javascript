/**
 * Supplier Management: Shared Utilities, Multi-Tenancy & Composite-FK Helpers
 */
import ForbiddenError from '../../../shared/errors/ForbiddenError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import {
  GSTIN_REGEX,
  PAN_REGEX,
  canUserSelectCompany,
  resolveActorContext,
  toNumber,
  toIsoString,
  normalizeUpperCode,
  formatSequenceCode,
  generateNextPrefixedCode,
  verifyCompanyExists,
  verifyBranchBelongsToCompany,
} from '../../Customer management/shared/customerManagement.utils.js';

export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export {
  GSTIN_REGEX,
  PAN_REGEX,
  canUserSelectCompany,
  resolveActorContext,
  toNumber,
  toIsoString,
  normalizeUpperCode,
  formatSequenceCode,
  generateNextPrefixedCode,
  verifyCompanyExists,
  verifyBranchBelongsToCompany,
};

/**
 * Resolves effective company_id enforcing strict tenant boundary isolation.
 * @param {Object|null} user
 * @param {number|string|null} [requestedCompanyId=null]
 * @returns {number|null}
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
      throw new ForbiddenError('You do not have permission to access supplier data for another company');
    }
    return Number(userCompId);
  }

  return normalizedRequested !== null && Number.isFinite(normalizedRequested)
    ? normalizedRequested
    : null;
};

/**
 * Asserts tenant ownership against a fetched database entity's company_id.
 * @param {Object|null} user
 * @param {number|string|null} entityCompanyId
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
    throw new ForbiddenError('You do not have permission to access supplier records for another company');
  }
};

/**
 * Resolves actor user ID ONLY if that user belongs to `companyId` in `users(company_id, id)`.
 * Platform SUPERADMIN users (`users.company_id IS NULL`) yield `null` for composite FK columns
 * while keeping real `userId` intact for audit logs.
 */
export const resolveCompanyScopedActorId = async (db, user, userId, companyId) => {
  if (!userId || !companyId) return null;
  const actorCompId = user?.companyId || user?.company_id || null;
  if (actorCompId !== null && actorCompId !== undefined) {
    return Number(actorCompId) === Number(companyId) ? Number(userId) : null;
  }

  const res = await db.query(
    `SELECT id FROM users WHERE id = $1 AND company_id = $2 LIMIT 1`,
    [userId, companyId]
  );
  return res.rowCount > 0 ? Number(userId) : null;
};

/**
 * Derives supplier display_name consistently if omitted.
 */
export const deriveSupplierDisplayName = ({ supplier_name = '', display_name = null } = {}) => {
  if (display_name && String(display_name).trim()) {
    return String(display_name).trim();
  }
  return supplier_name ? String(supplier_name).trim() : '';
};

/**
 * Verifies supplier exists and optionally matches company_id.
 */
export const verifySupplierBelongsToCompany = async (db, supplierId, companyId = null) => {
  const result = await db.query(
    `
      SELECT id, company_id, supplier_group_id, supplier_code, supplier_type,
             supplier_name, display_name, phone, gstin, credit_limit, credit_days,
             opening_balance, opening_balance_type, status
      FROM suppliers
      WHERE id = $1
    `,
    [supplierId]
  );
  if (result.rowCount === 0) {
    throw new NotFoundError(`Supplier with ID ${supplierId} not found`);
  }
  const supplier = result.rows[0];
  if (companyId !== null && companyId !== undefined && Number(supplier.company_id) !== Number(companyId)) {
    throw new BadRequestError(`Supplier with ID ${supplierId} does not belong to company ${companyId}`);
  }
  return supplier;
};

/**
 * Resolves an explicit or company-default branch_id required by `supplier_transactions.branch_id`.
 */
export const resolveBranchForCompany = async (db, companyId, requestedBranchId = null, user = null) => {
  const candidateBranchId = requestedBranchId || user?.branch_id || user?.branchId || null;
  if (candidateBranchId) {
    const branch = await verifyBranchBelongsToCompany(db, candidateBranchId, companyId);
    return Number(branch.id);
  }

  const fallbackRes = await db.query(
    `SELECT id FROM branches WHERE company_id = $1 ORDER BY is_main_branch DESC, id ASC LIMIT 1`,
    [companyId]
  );
  if (fallbackRes.rowCount === 0) {
    throw new BadRequestError(
      `branch_id is required to post supplier ledger entries for company ${companyId}`
    );
  }
  return Number(fallbackRes.rows[0].id);
};

export default {
  GSTIN_REGEX,
  PAN_REGEX,
  IFSC_REGEX,
  canUserSelectCompany,
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  resolveCompanyScopedActorId,
  toNumber,
  toIsoString,
  normalizeUpperCode,
  formatSequenceCode,
  generateNextPrefixedCode,
  deriveSupplierDisplayName,
  verifyCompanyExists,
  verifyBranchBelongsToCompany,
  verifySupplierBelongsToCompany,
  resolveBranchForCompany,
};

