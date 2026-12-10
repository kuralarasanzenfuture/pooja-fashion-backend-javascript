import { z } from 'zod';
import {
  toBool,
  toOptionalBool,
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  optionalDateStringSchema,
  companyIdParamSchema,
  idParamSchema,
} from '../../Customer management/shared/customerManagement.validation.js';
import { GSTIN_REGEX, PAN_REGEX, IFSC_REGEX } from './supplierManagement.utils.js';

export const supplierIdParamSchema = z.object({
  supplierId: positiveIdSchema,
});

export const optionalEmailSchema = z
  .string()
  .trim()
  .max(150)
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return val.toLowerCase();
  })
  .refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
    message: 'Invalid email format',
  });

export const optionalGstinSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return val.toUpperCase();
  })
  .refine((val) => !val || GSTIN_REGEX.test(val), {
    message: 'Invalid GSTIN format (expected 15-character Indian GSTIN, e.g. 33ABCDE1234F1Z5)',
  });

export const optionalPanSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return val.toUpperCase();
  })
  .refine((val) => !val || PAN_REGEX.test(val), {
    message: 'Invalid PAN format (expected 10-character PAN, e.g. ABCDE1234F)',
  });

export const optionalIfscSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return val.toUpperCase();
  })
  .refine((val) => !val || IFSC_REGEX.test(val), {
    message: 'Invalid IFSC code format (expected 11 characters, e.g. HDFC0001234)',
  });

export {
  toBool,
  toOptionalBool,
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  optionalDateStringSchema,
  companyIdParamSchema,
  idParamSchema,
};

