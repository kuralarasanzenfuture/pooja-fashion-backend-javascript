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
} from '../../Supplier Management/shared/supplierManagement.validation.js';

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

export const stockLocationIdParamSchema = z.object({
  locationId: positiveIdSchema,
});

export const variantIdParamSchema = z.object({
  variantId: positiveIdSchema,
});

export const branchIdParamSchema = z.object({
  branchId: positiveIdSchema,
});

export const positiveQtySchema = z.coerce
  .number()
  .positive('Quantity must be greater than 0')
  .refine((n) => Number.isFinite(n), 'Invalid quantity');

export const nonNegativeQtySchema = z.coerce
  .number()
  .min(0, 'Quantity cannot be negative')
  .refine((n) => Number.isFinite(n), 'Invalid quantity');

export const nonNegativeMoneySchema = z.coerce
  .number()
  .min(0, 'Amount cannot be negative')
  .refine((n) => Number.isFinite(n), 'Invalid amount');

export const optionalDateTimeStringSchema = z
  .string()
  .trim()
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Invalid date-time format')
  .optional()
  .nullable();
