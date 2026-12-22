import { z } from 'zod';
import { IFSC_REGEX } from './employeeManagement.utils.js';

export const positiveIdSchema = z.coerce
  .number({
    required_error: 'ID is required',
    invalid_type_error: 'ID must be a valid number',
  })
  .int('ID must be an integer')
  .positive('ID must be a positive integer');

export const optionalPositiveIdSchema = positiveIdSchema.nullable().optional();

export const idParamSchema = z.object({
  id: positiveIdSchema,
});

export const departmentIdParamSchema = z.object({
  departmentId: positiveIdSchema,
});

export const employeeIdParamSchema = z.object({
  employeeId: positiveIdSchema,
});

export const branchIdParamSchema = z.object({
  branchId: positiveIdSchema,
});

export const shiftIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const shiftParamSchema = z.object({
  shiftId: positiveIdSchema,
});

export const nullableTrimmedString = (maxLen = 255) =>
  z.preprocess(
    (val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      const trimmed = String(val).trim();
      return trimmed === '' ? null : trimmed;
    },
    z.string().max(maxLen).nullable().optional()
  );

export const toBool = (val) => {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    if (lower === 'true' || lower === '1' || lower === 'yes') return true;
    if (lower === 'false' || lower === '0' || lower === 'no') return false;
  }
  return val;
};

export const toOptionalBool = (val) => {
  if (val === undefined || val === null || val === '') return undefined;
  return toBool(val);
};

export const optionalEmailSchema = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    const trimmed = String(val).trim().toLowerCase();
    return trimmed === '' ? null : trimmed;
  },
  z.string().email('Invalid email address').max(150).nullable().optional()
);

export const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const optionalDateOnlySchema = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    const trimmed = String(val).trim();
    return trimmed === '' ? null : trimmed;
  },
  z
    .string()
    .regex(DATE_ONLY_REGEX, 'Date must be in YYYY-MM-DD format')
    .nullable()
    .optional()
);

export const requiredDateOnlySchema = z.preprocess(
  (val) => (typeof val === 'string' ? val.trim() : val),
  z
    .string({ required_error: 'Date is required' })
    .regex(DATE_ONLY_REGEX, 'Date must be in YYYY-MM-DD format')
);

export const optionalIfscSchema = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    const trimmed = String(val).trim().toUpperCase();
    return trimmed === '' ? null : trimmed;
  },
  z
    .string()
    .regex(IFSC_REGEX, 'Invalid IFSC code format (e.g., SBIN0001234)')
    .max(15)
    .nullable()
    .optional()
);

export const TIME_ONLY_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/;

export const requiredTimeSchema = z.preprocess(
  (val) => (typeof val === 'string' ? val.trim() : val),
  z
    .string({ required_error: 'Time is required' })
    .regex(TIME_ONLY_REGEX, 'Time must be in HH:MM or HH:MM:SS format')
);

export const optionalTimeSchema = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    const trimmed = String(val).trim();
    return trimmed === '' ? null : trimmed;
  },
  z
    .string()
    .regex(TIME_ONLY_REGEX, 'Time must be in HH:MM or HH:MM:SS format')
    .nullable()
    .optional()
);

const isValidFlexibleTimestamp = (val) => {
  if (val === null || val === undefined) return true;
  if (val instanceof Date) return !Number.isNaN(val.getTime());
  if (typeof val !== 'string') return false;
  let str = val.trim();
  if (!str) return false;
  if (/^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}/.test(str)) {
    str = str.replace(/\s+/, 'T');
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(str)) {
    str = `${str}:00`;
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(Z|[+-]\d{2}:?\d{2})$/i.test(str)) {
    str = str.replace(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(Z|[+-]\d{2}:?\d{2})$/i, '$1:00$2');
  }
  const candidate = /(Z|[+-]\d{2}:?\d{2})$/i.test(str) ? str : `${str}+05:30`;
  return !Number.isNaN(new Date(candidate).getTime());
};

export const optionalTimestampSchema = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    if (val instanceof Date) return val;
    const trimmed = String(val).trim();
    return trimmed === '' ? null : trimmed;
  },
  z
    .union([z.string(), z.date()])
    .refine(isValidFlexibleTimestamp, 'Invalid timestamp format')
    .nullable()
    .optional()
);

export const optionalLatitudeSchema = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return Number(val);
  },
  z
    .number({ invalid_type_error: 'Latitude must be a number' })
    .min(-90, 'Latitude must be between -90 and 90')
    .max(90, 'Latitude must be between -90 and 90')
    .nullable()
    .optional()
);

export const optionalLongitudeSchema = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return Number(val);
  },
  z
    .number({ invalid_type_error: 'Longitude must be a number' })
    .min(-180, 'Longitude must be between -180 and 180')
    .max(180, 'Longitude must be between -180 and 180')
    .nullable()
    .optional()
);

export const stripEmptyQueryValues = (obj = {}) => {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== '' && v !== undefined) {
      out[k] = v;
    }
  }
  return out;
};

export const basePaginationQuerySchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.string().trim().optional(),
  sort_by: z.string().trim().optional(),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
  search: z.string().trim().max(150).optional(),
  is_active: z.enum(['true', 'false']).optional(),
});
