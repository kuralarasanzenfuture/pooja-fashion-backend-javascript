/**
 * Purchase Management: Shared Utilities, Multi-Tenancy & Cross-Module Verification Helpers
 */
import ForbiddenError from '../../../shared/errors/ForbiddenError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import {
  canUserSelectCompany,
  resolveActorContext,
  resolveCompanyScopedActorId,
  verifySupplierBelongsToCompany,
  verifyCompanyExists,
  verifyBranchBelongsToCompany,
  generateNextPrefixedCode,
  normalizeUpperCode,
  formatSequenceCode,
  toNumber,
  toIsoString,
} from '../../Supplier Management/shared/supplierManagement.utils.js';
import {
  formatDateOnly,
  roundQty,
  roundMoney,
  resolveBranchForCompany,
  verifyStockLocationBelongsToCompany,
  resolveDefaultStockLocation,
  verifyProductVariantInCompany,
  verifyUnitInCompany,
} from '../../Stock Management/shared/stockManagement.utils.js';

export {
  canUserSelectCompany,
  resolveActorContext,
  resolveCompanyScopedActorId,
  verifySupplierBelongsToCompany,
  verifyCompanyExists,
  verifyBranchBelongsToCompany,
  resolveBranchForCompany,
  verifyStockLocationBelongsToCompany,
  resolveDefaultStockLocation,
  verifyProductVariantInCompany,
  verifyUnitInCompany,
  generateNextPrefixedCode,
  normalizeUpperCode,
  formatSequenceCode,
  formatDateOnly,
  roundQty,
  roundMoney,
  toNumber,
  toIsoString,
};

export const roundUnitCost = (val) => {
  const num = Number(val || 0);
  if (!Number.isFinite(num) || num === 0) return 0;
  return Math.sign(num) * (Math.round(Math.abs(num) * 10000 + 1e-9) / 10000);
};

/**
 * Enforces multi-tenant isolation for Purchase Management requests.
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
      throw new ForbiddenError('You do not have permission to access purchase data for another company');
    }
    return Number(userCompId);
  }

  return normalizedRequested !== null && Number.isFinite(normalizedRequested)
    ? normalizedRequested
    : null;
};

/**
 * Asserts tenant access against a fetched entity's company_id.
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
    throw new ForbiddenError('You do not have permission to access purchase records for another company');
  }
};

/**
 * Verifies purchase order exists and optionally belongs to companyId.
 */
export const verifyPurchaseOrderInCompany = async (db, orderId, companyId = null) => {
  const res = await db.query(
    `SELECT * FROM purchase_orders WHERE id = $1`,
    [orderId]
  );
  if (res.rowCount === 0) {
    throw new NotFoundError(`Purchase order with ID ${orderId} not found`);
  }
  const order = res.rows[0];
  if (companyId !== null && companyId !== undefined && Number(order.company_id) !== Number(companyId)) {
    throw new BadRequestError(`Purchase order #${orderId} does not belong to company ${companyId}`);
  }
  return order;
};

export default {
  canUserSelectCompany,
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  resolveCompanyScopedActorId,
  verifyCompanyExists,
  verifyBranchBelongsToCompany,
  resolveBranchForCompany,
  verifySupplierBelongsToCompany,
  verifyStockLocationBelongsToCompany,
  resolveDefaultStockLocation,
  verifyProductVariantInCompany,
  verifyUnitInCompany,
  verifyPurchaseOrderInCompany,
  generateNextPrefixedCode,
  normalizeUpperCode,
  formatSequenceCode,
  formatDateOnly,
  roundQty,
  roundMoney,
  roundUnitCost,
  toNumber,
  toIsoString,
};
