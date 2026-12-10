/**
 * Stock Management: Shared Utilities, Multi-Tenancy & Master Verification Helpers
 */
import ForbiddenError from '../../../shared/errors/ForbiddenError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import {
  canUserSelectCompany,
  resolveActorContext,
  toNumber,
  toIsoString,
  normalizeUpperCode,
  formatSequenceCode,
  generateNextPrefixedCode,
  verifyCompanyExists,
  verifyBranchBelongsToCompany,
} from '../../Supplier Management/shared/supplierManagement.utils.js';

export {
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

export const formatDateOnly = (val) => {
  if (!val) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString().slice(0, 10);
  }
  const str = String(val).trim();
  if (!str) return null;
  return str.length >= 10 ? str.slice(0, 10) : str;
};

export const roundQty = (val) => Number((Number(val || 0)).toFixed(3));
export const roundMoney = (val) => Number((Number(val || 0)).toFixed(2));

/**
 * Enforces multi-tenant isolation for Stock Management requests.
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
      throw new ForbiddenError('You do not have permission to access stock data for another company');
    }
    return Number(userCompId);
  }

  return normalizedRequested !== null && Number.isFinite(normalizedRequested)
    ? normalizedRequested
    : null;
};

/**
 * Asserts tenant access against an entity's company_id.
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
    throw new ForbiddenError('You do not have permission to access stock records for another company');
  }
};

/**
 * Resolves a valid branch_id for a company from explicit input, user context, or main branch fallback.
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
    throw new BadRequestError(`branch_id is required for stock operations in company ${companyId}`);
  }
  return Number(fallbackRes.rows[0].id);
};

/**
 * Verifies a stock location belongs to company (and optionally branch).
 */
export const verifyStockLocationBelongsToCompany = async (
  db,
  locationId,
  companyId = null,
  branchId = null
) => {
  const res = await db.query(
    `
      SELECT id, company_id, branch_id, location_code, location_name,
             location_type, is_default, is_active
      FROM stock_locations
      WHERE id = $1
    `,
    [locationId]
  );
  if (res.rowCount === 0) {
    throw new NotFoundError(`Stock location with ID ${locationId} not found`);
  }
  const location = res.rows[0];
  if (companyId !== null && companyId !== undefined && Number(location.company_id) !== Number(companyId)) {
    throw new BadRequestError(
      `Stock location ${locationId} does not belong to company ${companyId}`
    );
  }
  if (branchId !== null && branchId !== undefined && Number(location.branch_id) !== Number(branchId)) {
    throw new BadRequestError(
      `Stock location ${locationId} does not belong to branch ${branchId}`
    );
  }
  return location;
};

/**
 * Resolves the default active stock location for a branch (or first active location in company).
 */
export const resolveDefaultStockLocation = async (db, companyId, branchId = null) => {
  const res = await db.query(
    `
      SELECT id, company_id, branch_id, location_code, location_name, location_type, is_default, is_active
      FROM stock_locations
      WHERE company_id = $1
        AND is_active = TRUE
        AND ($2::BIGINT IS NULL OR branch_id = $2)
      ORDER BY is_default DESC, id ASC
      LIMIT 1
    `,
    [companyId, branchId]
  );
  if (res.rowCount === 0) {
    throw new BadRequestError(
      `No active stock location found for company ${companyId}${branchId ? ` and branch ${branchId}` : ''}`
    );
  }
  return res.rows[0];
};

/**
 * Verifies product + variant belong to the company and fetches product metadata for snapshots.
 */
export const verifyProductVariantInCompany = async (db, productId, variantId, companyId = null) => {
  const res = await db.query(
    `
      SELECT
        pv.id AS variant_id,
        pv.company_id,
        pv.product_id,
        pv.variant_code,
        pv.variant_name,
        pv.is_active AS variant_active,
        p.product_code,
        p.product_name,
        p.default_unit_id,
        p.track_stock,
        p.allow_negative_stock,
        p.is_active AS product_active,
        (
          SELECT pvi.sku
          FROM product_variant_items pvi
          WHERE pvi.variant_id = pv.id AND pvi.company_id = pv.company_id
          ORDER BY pvi.is_default DESC, pvi.id ASC
          LIMIT 1
        ) AS default_sku
      FROM product_variants pv
      JOIN products p ON pv.product_id = p.id
      WHERE pv.id = $1
    `,
    [variantId]
  );

  if (res.rowCount === 0) {
    throw new NotFoundError(`Product variant with ID ${variantId} not found`);
  }

  const row = res.rows[0];
  if (productId !== null && productId !== undefined && Number(row.product_id) !== Number(productId)) {
    throw new BadRequestError(
      `Variant ID ${variantId} does not belong to product ID ${productId}`
    );
  }
  if (companyId !== null && companyId !== undefined && Number(row.company_id) !== Number(companyId)) {
    throw new BadRequestError(
      `Product variant ID ${variantId} does not belong to company ${companyId}`
    );
  }

  return row;
};

/**
 * Verifies unit exists and belongs to the same company.
 */
export const verifyUnitInCompany = async (db, unitId, companyId) => {
  const res = await db.query(
    `
      SELECT id, company_id, unit_code, unit_name, decimal_places, is_active
      FROM units
      WHERE id = $1
    `,
    [unitId]
  );
  if (res.rowCount === 0) {
    throw new NotFoundError(`Unit with ID ${unitId} not found`);
  }
  const unit = res.rows[0];
  if (companyId !== null && companyId !== undefined && Number(unit.company_id) !== Number(companyId)) {
    throw new BadRequestError(`Unit ID ${unitId} does not belong to company ${companyId}`);
  }
  return unit;
};

export default {
  canUserSelectCompany,
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  toNumber,
  toIsoString,
  formatDateOnly,
  roundQty,
  roundMoney,
  normalizeUpperCode,
  formatSequenceCode,
  generateNextPrefixedCode,
  verifyCompanyExists,
  verifyBranchBelongsToCompany,
  resolveBranchForCompany,
  verifyStockLocationBelongsToCompany,
  resolveDefaultStockLocation,
  verifyProductVariantInCompany,
  verifyUnitInCompany,
};
