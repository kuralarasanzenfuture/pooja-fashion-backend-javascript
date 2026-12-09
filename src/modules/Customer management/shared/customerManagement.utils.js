/**
 * Customer Management: Shared Utilities & Multi-Tenancy Helpers
 */
import ForbiddenError from '../../../shared/errors/ForbiddenError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

/**
 * Only platform SUPERADMIN and unattached ADMIN (without company_id) can switch companies.
 * Tenant-bound users are strictly scoped to their JWT company_id.
 * @param {Object|null} user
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
 * Resolves effective company_id with strict tenant boundary enforcement.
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
      throw new ForbiddenError('You do not have permission to access customer data for another company');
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
    throw new ForbiddenError('You do not have permission to access customer records for another company');
  }
};

/**
 * Resolves `{ user, userId }` cleanly from `req.user` or scalar ID.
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

export const toNumber = (val, fallback = null) => {
  if (val === null || val === undefined || val === '') return fallback;
  const num = Number(val);
  return Number.isNaN(num) ? fallback : num;
};

export const toIsoString = (val) => {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

export const normalizeUpperCode = (code) => {
  if (!code || typeof code !== 'string') return '';
  return code
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '_')
    .replace(/[^A-Z0-9_-]/g, '');
};

export const formatSequenceCode = (prefix, nextNumber, padLength = 4) => {
  return `${prefix}${String(Math.max(1, Number(nextNumber) || 1)).padStart(padLength, '0')}`;
};

/**
 * Safely derives next sequential document/code number scoped to company_id.
 */
export const generateNextPrefixedCode = async (
  db,
  tableName,
  columnName,
  companyId,
  prefix,
  padLength = 4
) => {
  const query = `
    SELECT COALESCE(
      MAX(
        CAST(
          NULLIF(REGEXP_REPLACE(SUBSTRING(${columnName} FROM LENGTH($2) + 1), '[^0-9]', '', 'g'), '')
          AS BIGINT
        )
      ),
      0
    ) AS max_seq
    FROM ${tableName}
    WHERE company_id = $1
      AND ${columnName} LIKE $3
  `;
  const result = await db.query(query, [companyId, prefix, `${prefix}%`]);
  const nextSeq = Number(result.rows[0]?.max_seq || 0) + 1;
  return formatSequenceCode(prefix, nextSeq, padLength);
};

/**
 * Derives customer display_name consistently across individual and business profiles.
 */
export const deriveCustomerDisplayName = ({
  customer_type = 'individual',
  first_name = null,
  last_name = null,
  business_name = null,
  display_name = null,
} = {}) => {
  if (display_name && String(display_name).trim()) {
    return String(display_name).trim();
  }
  if (String(customer_type).toLowerCase() === 'business' && business_name && String(business_name).trim()) {
    return String(business_name).trim();
  }
  const fullName = [first_name, last_name]
    .map((p) => (p ? String(p).trim() : ''))
    .filter(Boolean)
    .join(' ');
  if (fullName) return fullName;
  if (business_name && String(business_name).trim()) return String(business_name).trim();
  return '';
};

/**
 * Verifies company existence in DB.
 */
export const verifyCompanyExists = async (db, companyId) => {
  const result = await db.query(
    `SELECT id, company_code, company_name FROM companies WHERE id = $1`,
    [companyId]
  );
  if (result.rowCount === 0) {
    throw new NotFoundError(`Company with ID ${companyId} not found`);
  }
  return result.rows[0];
};

/**
 * Verifies branch exists and belongs to the specified company.
 */
export const verifyBranchBelongsToCompany = async (db, branchId, companyId) => {
  if (branchId === null || branchId === undefined || branchId === '') return null;
  const result = await db.query(
    `SELECT id, company_id, branch_code, branch_name, status FROM branches WHERE id = $1 AND company_id = $2`,
    [branchId, companyId]
  );
  if (result.rowCount === 0) {
    throw new BadRequestError(`Branch with ID ${branchId} does not belong to company ${companyId}`);
  }
  return result.rows[0];
};

/**
 * Verifies customer exists and belongs to the specified company.
 */
export const verifyCustomerBelongsToCompany = async (db, customerId, companyId = null) => {
  const result = await db.query(
    `
      SELECT id, company_id, customer_group_id, customer_code, customer_type,
             display_name, phone, gstin, credit_limit, credit_days, status
      FROM customers
      WHERE id = $1
    `,
    [customerId]
  );
  if (result.rowCount === 0) {
    throw new NotFoundError(`Customer with ID ${customerId} not found`);
  }
  const customer = result.rows[0];
  if (companyId !== null && companyId !== undefined && Number(customer.company_id) !== Number(companyId)) {
    throw new BadRequestError(`Customer with ID ${customerId} does not belong to company ${companyId}`);
  }
  return customer;
};

export default {
  GSTIN_REGEX,
  PAN_REGEX,
  canUserSelectCompany,
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  toNumber,
  toIsoString,
  normalizeUpperCode,
  formatSequenceCode,
  generateNextPrefixedCode,
  deriveCustomerDisplayName,
  verifyCompanyExists,
  verifyBranchBelongsToCompany,
  verifyCustomerBelongsToCompany,
};

