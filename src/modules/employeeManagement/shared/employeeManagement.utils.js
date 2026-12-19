/**
 * Employee Management (Departments, Designations, Employees, Branch Assignments,
 * Emergency Contacts, Bank Accounts & Documents):
 * Shared Multi-Tenancy, Encryption, Verification & Sequence Helpers
 */
import crypto from 'crypto';
import env from '../../../config/env.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import ForbiddenError from '../../../shared/errors/ForbiddenError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  canUserSelectCompany,
  resolveActorContext,
  resolveCompanyScopedActorId,
  toNumber,
  toIsoString,
  normalizeUpperCode,
  formatSequenceCode,
  generateNextPrefixedCode,
  verifyCompanyExists,
} from '../../Supplier Management/shared/supplierManagement.utils.js';

export {
  canUserSelectCompany,
  resolveActorContext,
  resolveCompanyScopedActorId,
  toNumber,
  toIsoString,
  normalizeUpperCode,
  formatSequenceCode,
  generateNextPrefixedCode,
  verifyCompanyExists,
};

export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

const ENCRYPTION_PREFIX = 'enc:v1:';

const getEncryptionKey = () => {
  const secret =
    process.env.EMPLOYEE_DATA_ENCRYPTION_KEY ||
    process.env.JWT_ACCESS_SECRET ||
    env.JWT_ACCESS_SECRET ||
    'pooja-fashion-employee-encryption-key';
  return crypto.createHash('sha256').update(String(secret)).digest();
};

/**
 * Encrypt sensitive account or document numbers with AES-256-GCM.
 */
export const encryptSensitiveValue = (plainValue) => {
  if (plainValue === null || plainValue === undefined) return null;
  const text = String(plainValue).trim();
  if (!text) return null;
  if (text.startsWith(ENCRYPTION_PREFIX)) return text;

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${ENCRYPTION_PREFIX}${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
};

/**
 * Decrypt AES-256-GCM encoded sensitive numbers safely.
 */
export const decryptSensitiveValue = (storedValue) => {
  if (storedValue === null || storedValue === undefined) return null;
  const text = String(storedValue).trim();
  if (!text) return null;
  if (!text.startsWith(ENCRYPTION_PREFIX)) return text;

  const parts = text.slice(ENCRYPTION_PREFIX.length).split(':');
  if (parts.length !== 3) return null;

  try {
    const [ivHex, tagHex, cipherHex] = parts;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getEncryptionKey(),
      Buffer.from(ivHex, 'hex')
    );
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(cipherHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
};

/**
 * Extract last 4 characters/digits for display (e.g., bank account last4).
 */
export const extractLast4Digits = (value) => {
  if (value === null || value === undefined) return null;
  const cleaned = String(value).replace(/\s+/g, '').trim();
  if (!cleaned) return null;
  return cleaned.length <= 4 ? cleaned : cleaned.slice(-4);
};

/**
 * Mask sensitive number leaving trailing characters visible.
 */
export const maskSensitiveNumber = (value, visibleLast = 4) => {
  if (value === null || value === undefined) return null;
  const cleaned = String(value).trim();
  if (!cleaned) return null;
  if (cleaned.length <= visibleLast) {
    return '*'.repeat(cleaned.length);
  }
  const tail = cleaned.slice(-visibleLast);
  const maskCount = Math.max(4, cleaned.length - visibleLast);
  return `${'*'.repeat(maskCount)}${tail}`;
};

/**
 * Normalize DATE/TIMESTAMPTZ values to YYYY-MM-DD strings.
 */
export const formatDateOnly = (val) => {
  if (!val) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString().slice(0, 10);
  }
  const str = String(val).trim();
  if (!str) return null;
  return str.length >= 10 ? str.slice(0, 10) : str;
};

/**
 * Enforces multi-tenant isolation for Employee Management requests.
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
      throw new ForbiddenError(
        'You do not have permission to access employee master records for another company'
      );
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
    throw new ForbiddenError(
      'You do not have permission to access employee master records for another company'
    );
  }
};

/**
 * Verifies a department exists, belongs to companyId, and optionally is active.
 */
export const verifyDepartmentInCompany = async (
  db,
  departmentId,
  companyId = null,
  { requireActive = false } = {}
) => {
  const res = await db.query(`SELECT * FROM departments WHERE id = $1`, [departmentId]);
  if (res.rowCount === 0) {
    throw new NotFoundError(`Department with ID ${departmentId} not found`);
  }
  const department = res.rows[0];
  if (
    companyId !== null &&
    companyId !== undefined &&
    Number(department.company_id) !== Number(companyId)
  ) {
    throw new BadRequestError(`Department #${departmentId} does not belong to company ${companyId}`);
  }
  if (requireActive && !department.is_active) {
    throw new BadRequestError(`Department "${department.department_name}" is inactive`);
  }
  return department;
};

/**
 * Verifies a designation exists, belongs to companyId, and optionally matches departmentId.
 */
export const verifyDesignationInCompany = async (
  db,
  designationId,
  companyId = null,
  { requireActive = false, departmentId = null } = {}
) => {
  const res = await db.query(`SELECT * FROM employee_designations WHERE id = $1`, [designationId]);
  if (res.rowCount === 0) {
    throw new NotFoundError(`Employee designation with ID ${designationId} not found`);
  }
  const designation = res.rows[0];
  if (
    companyId !== null &&
    companyId !== undefined &&
    Number(designation.company_id) !== Number(companyId)
  ) {
    throw new BadRequestError(
      `Designation #${designationId} does not belong to company ${companyId}`
    );
  }
  if (requireActive && !designation.is_active) {
    throw new BadRequestError(`Designation "${designation.designation_name}" is inactive`);
  }
  if (
    departmentId !== null &&
    departmentId !== undefined &&
    designation.department_id !== null &&
    designation.department_id !== undefined &&
    Number(designation.department_id) !== Number(departmentId)
  ) {
    throw new BadRequestError(
      `Designation "${designation.designation_name}" belongs to a different department (#${designation.department_id})`
    );
  }
  return designation;
};

/**
 * Verifies an employee exists and optionally belongs to companyId.
 */
export const verifyEmployeeInCompany = async (db, employeeId, companyId = null) => {
  const res = await db.query(`SELECT * FROM employees WHERE id = $1`, [employeeId]);
  if (res.rowCount === 0) {
    throw new NotFoundError(`Employee with ID ${employeeId} not found`);
  }
  const employee = res.rows[0];
  if (
    companyId !== null &&
    companyId !== undefined &&
    Number(employee.company_id) !== Number(companyId)
  ) {
    throw new ForbiddenError(`Employee #${employeeId} does not belong to company ${companyId}`);
  }
  return employee;
};

/**
 * Verifies a branch exists and belongs to companyId.
 */
export const verifyBranchInCompany = async (db, branchId, companyId = null) => {
  const res = await db.query(`SELECT * FROM branches WHERE id = $1`, [branchId]);
  if (res.rowCount === 0) {
    throw new NotFoundError(`Branch with ID ${branchId} not found`);
  }
  const branch = res.rows[0];
  if (
    companyId !== null &&
    companyId !== undefined &&
    Number(branch.company_id) !== Number(companyId)
  ) {
    throw new BadRequestError(`Branch #${branchId} does not belong to company ${companyId}`);
  }
  return branch;
};

/**
 * Verifies a user exists, is company-compatible, and isn't linked to another employee.
 */
export const verifyUserInCompany = async (
  db,
  userId,
  companyId = null,
  excludeEmployeeId = null
) => {
  const res = await db.query(`SELECT id, company_id, username, status FROM users WHERE id = $1`, [
    userId,
  ]);
  if (res.rowCount === 0) {
    throw new NotFoundError(`User with ID ${userId} not found`);
  }
  const userRow = res.rows[0];
  if (
    companyId !== null &&
    companyId !== undefined &&
    userRow.company_id !== null &&
    userRow.company_id !== undefined &&
    Number(userRow.company_id) !== Number(companyId)
  ) {
    throw new BadRequestError(`User #${userId} does not belong to company ${companyId}`);
  }

  const dupRes = await db.query(
    `
      SELECT id FROM employees
      WHERE user_id = $1
      ${excludeEmployeeId ? 'AND id <> $2' : ''}
      LIMIT 1
    `,
    excludeEmployeeId ? [userId, excludeEmployeeId] : [userId]
  );
  if (dupRes.rowCount > 0) {
    throw new ConflictError(`User #${userId} is already linked to another employee`);
  }

  return userRow;
};

/**
 * Verifies a shift exists, belongs to companyId, and optionally is active.
 */
export const verifyShiftInCompany = async (
  db,
  shiftId,
  companyId = null,
  { requireActive = false } = {}
) => {
  const res = await db.query(`SELECT * FROM employee_shifts WHERE id = $1`, [shiftId]);
  if (res.rowCount === 0) {
    throw new NotFoundError(`Employee shift with ID ${shiftId} not found`);
  }
  const shift = res.rows[0];
  if (
    companyId !== null &&
    companyId !== undefined &&
    Number(shift.company_id) !== Number(companyId)
  ) {
    throw new BadRequestError(`Shift #${shiftId} does not belong to company ${companyId}`);
  }
  if (requireActive && !shift.is_active) {
    throw new BadRequestError(`Shift "${shift.shift_name}" is inactive`);
  }
  return shift;
};

export const roundMoney = (val) => {
  const num = Number(val || 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
};

export const formatTimeShort = (val) => {
  if (!val) return null;
  const str = String(val).trim();
  const match = str.match(/^(\d{2}:\d{2})/);
  return match ? match[1] : str;
};

export const previousDateOnly = (dateOnlyStr) => {
  if (!dateOnlyStr) return null;
  const d = new Date(`${String(dateOnlyStr).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};
