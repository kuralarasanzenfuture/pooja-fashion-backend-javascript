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
 * Normalize DATE/TIMESTAMPTZ values to YYYY-MM-DD strings without UTC timezone day-shift.
 */
export const formatDateOnly = (val) => {
  if (!val) return null;
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return null;
    const year = val.getFullYear();
    const month = String(val.getMonth() + 1).padStart(2, '0');
    const day = String(val.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  const str = String(val).trim();
  if (!str) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    const year = parsed.getFullYear();
    const month = String(parsed.getMonth() + 1).padStart(2, '0');
    const day = String(parsed.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return str;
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

export const nextDateOnly = (dateOnlyStr) => {
  if (!dateOnlyStr) return null;
  const d = new Date(`${String(dateOnlyStr).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

export const ATTENDANCE_DEFAULT_TIMEZONE = 'Asia/Kolkata';
export const ATTENDANCE_DEFAULT_OFFSET = '+05:30';

export const parseTimeToMinutes = (timeStr) => {
  if (!timeStr) return null;
  const match = String(timeStr)
    .trim()
    .match(/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
};

/**
 * Parse a Date or timestamp string. Strings without an explicit timezone offset
 * default to the shop timezone (+05:30) rather than process host local time.
 */
export const parseFlexibleTimestamp = (input, defaultOffset = ATTENDANCE_DEFAULT_OFFSET) => {
  if (input === null || input === undefined || input === '') return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }

  let str = String(input).trim();
  if (!str) return null;

  // Normalize "YYYY-MM-DD HH:mm" or "YYYY-MM-DD HH:mm:ss" -> "YYYY-MM-DDTHH:mm:ss..."
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(str)) {
    str = str.replace(/\s+/, 'T');
  }

  // Append :00 seconds if missing (e.g. "2026-12-17T09:25")
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(str)) {
    str = `${str}:00`;
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(Z|[+-]\d{2}:?\d{2})$/i.test(str)) {
    str = str.replace(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(Z|[+-]\d{2}:?\d{2})$/i, '$1:00$2');
  }

  const hasZone = /(Z|[+-]\d{2}:?\d{2})$/i.test(str);
  const candidate = hasZone ? str : `${str}${defaultOffset}`;
  const dateObj = new Date(candidate);
  return Number.isNaN(dateObj.getTime()) ? null : dateObj;
};

/**
 * Extract local calendar date (YYYY-MM-DD), time strings, and minutes since midnight
 * in the configured timeZone.
 */
export const getLocalDateAndMinutes = (
  timestampInput,
  timeZone = ATTENDANCE_DEFAULT_TIMEZONE
) => {
  const dateObj = parseFlexibleTimestamp(timestampInput);
  if (!dateObj) return null;

  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    hourCycle: 'h23',
  });

  const parts = {};
  for (const part of formatter.formatToParts(dateObj)) {
    if (part.type !== 'literal') {
      parts[part.type] = part.value;
    }
  }

  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  const second = Number(parts.second);
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  const ss = String(second).padStart(2, '0');

  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: hour * 60 + minute,
    hhmm: `${hh}:${mm}`,
    hhmmss: `${hh}:${mm}:${ss}`,
    dateObj,
  };
};

/**
 * Combine an attendance date and a time-only string (HH:MM or HH:MM:SS) or full timestamp
 * into an ISO string in company timezone.
 */
export const combineDateAndTimeInZone = (
  dateStr,
  timeOrTimestamp,
  offset = ATTENDANCE_DEFAULT_OFFSET
) => {
  if (timeOrTimestamp === null || timeOrTimestamp === undefined || timeOrTimestamp === '') {
    return null;
  }
  const str = String(timeOrTimestamp).trim();
  const timeMatch = str.match(/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/);
  if (timeMatch && dateStr) {
    const cleanDate = String(dateStr).slice(0, 10);
    const sec = timeMatch[3] || '00';
    return `${cleanDate}T${timeMatch[1]}:${timeMatch[2]}:${sec}${offset}`;
  }
  const parsed = parseFlexibleTimestamp(timeOrTimestamp, offset);
  return parsed ? parsed.toISOString() : null;
};

const dayDiffBetweenDates = (baseDateStr, targetDateStr) => {
  const a = new Date(`${String(baseDateStr).slice(0, 10)}T00:00:00Z`);
  const b = new Date(`${String(targetDateStr).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return 0;
  return Math.round((b.getTime() - a.getTime()) / (24 * 60 * 60 * 1000));
};

/**
 * Calculate daily attendance metrics (total_work_minutes, late_minutes, overtime_minutes,
 * early_departure_minutes) and derived attendance_status against a shift schedule.
 */
export const computeAttendanceMetrics = ({
  attendanceDate,
  firstCheckIn = null,
  lastCheckOut = null,
  shift = null,
  attendanceStatus = null,
  deductBreak = true,
  timeZone = ATTENDANCE_DEFAULT_TIMEZONE,
}) => {
  const checkInInfo = firstCheckIn ? getLocalDateAndMinutes(firstCheckIn, timeZone) : null;
  const checkOutInfo = lastCheckOut ? getLocalDateAndMinutes(lastCheckOut, timeZone) : null;

  let shiftStartMin = null;
  let shiftEndMin = null;
  let shiftSpanMin = 0;
  let breakMinutes = 0;
  let graceMinutes = 0;

  if (shift) {
    shiftStartMin = parseTimeToMinutes(shift.start_time);
    const rawEndMin = parseTimeToMinutes(shift.end_time);
    breakMinutes = Math.max(0, Number(shift.break_minutes || 0));
    graceMinutes = Math.max(0, Number(shift.grace_minutes || 0));
    if (shiftStartMin !== null && rawEndMin !== null) {
      shiftEndMin = rawEndMin <= shiftStartMin ? rawEndMin + 1440 : rawEndMin;
      shiftSpanMin = shiftEndMin - shiftStartMin;
    }
  }

  let totalWorkMinutes = 0;
  let lateMinutes = 0;
  let overtimeMinutes = 0;
  let earlyDepartureMinutes = 0;

  const baseDate = String(attendanceDate || checkInInfo?.date || '').slice(0, 10);

  if (checkInInfo && checkOutInfo) {
    const rawSpan = Math.max(
      0,
      Math.round((checkOutInfo.dateObj.getTime() - checkInInfo.dateObj.getTime()) / 60000)
    );
    const appliedBreak = deductBreak && breakMinutes > 0 && rawSpan > breakMinutes ? breakMinutes : 0;
    totalWorkMinutes = Math.max(0, rawSpan - appliedBreak);
  }

  const isNonWorkingStatus = ['absent', 'leave', 'holiday', 'week_off'].includes(
    attendanceStatus || ''
  );

  if (!isNonWorkingStatus && shiftStartMin !== null && checkInInfo && baseDate) {
    const inDayDiff = dayDiffBetweenDates(baseDate, checkInInfo.date);
    const inOffset = inDayDiff * 1440 + checkInInfo.minutes;
    const graceCutoff = shiftStartMin + graceMinutes;
    if (inOffset > graceCutoff) {
      lateMinutes = inOffset - graceCutoff;
    }
  }

  if (!isNonWorkingStatus && shiftEndMin !== null && checkInInfo && checkOutInfo && baseDate) {
    const outDayDiff = dayDiffBetweenDates(baseDate, checkOutInfo.date);
    const outOffset = outDayDiff * 1440 + checkOutInfo.minutes;
    if (outOffset < shiftEndMin) {
      earlyDepartureMinutes = shiftEndMin - outOffset;
    } else if (outOffset > shiftEndMin) {
      const scheduledWorkMin = deductBreak
        ? Math.max(0, shiftSpanMin - breakMinutes)
        : shiftSpanMin;
      const extraWorkMin = Math.max(0, totalWorkMinutes - scheduledWorkMin);
      overtimeMinutes = Math.min(outOffset - shiftEndMin, extraWorkMin);
    }
  }

  let resolvedStatus = attendanceStatus;
  if (!resolvedStatus) {
    if (!checkInInfo && !checkOutInfo) {
      resolvedStatus = 'absent';
    } else if (lateMinutes > 0) {
      resolvedStatus = 'late';
    } else {
      resolvedStatus = 'present';
    }
  }

  return {
    attendance_status: resolvedStatus,
    total_work_minutes: totalWorkMinutes,
    late_minutes: lateMinutes,
    overtime_minutes: overtimeMinutes,
    early_departure_minutes: earlyDepartureMinutes,
  };
};

/**
 * Resolve the active assigned shift for an employee on a specific date.
 * Prefers branch-matching active assignments with latest effective_from.
 */
export const resolveEmployeeShiftForDate = async (
  db,
  companyId,
  employeeId,
  attendanceDate,
  branchId = null
) => {
  const res = await db.query(
    `
      SELECT
        es.*,
        esa.id AS shift_assignment_id,
        esa.branch_id AS assignment_branch_id
      FROM employee_shift_assignments esa
      INNER JOIN employee_shifts es
        ON es.company_id = esa.company_id
       AND es.id = esa.shift_id
      WHERE esa.company_id = $1
        AND esa.employee_id = $2
        AND esa.assignment_status = 'active'
        AND esa.effective_from <= $3::date
        AND (esa.effective_to IS NULL OR esa.effective_to >= $3::date)
        AND es.is_active = TRUE
      ORDER BY
        CASE WHEN $4::bigint IS NOT NULL AND esa.branch_id = $4::bigint THEN 0 ELSE 1 END,
        esa.effective_from DESC,
        esa.id DESC
      LIMIT 1
    `,
    [companyId, employeeId, attendanceDate, branchId ?? null]
  );
  return res.rows[0] || null;
};
