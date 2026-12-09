import { z } from 'zod';

export const toBool = (val) => {
  if (val === 'true' || val === 'TRUE' || val === true || val === 1 || val === '1') return true;
  if (val === 'false' || val === 'FALSE' || val === false || val === 0 || val === '0') return false;
  return val;
};

export const toOptionalBool = (val) => {
  if (val === undefined || val === null || val === '') return undefined;
  return toBool(val);
};

export const positiveIdSchema = z
  .union([
    z.string().regex(/^[1-9]\d*$/, 'Must be a positive numeric ID string'),
    z.number().int().positive(),
  ])
  .transform((val) => String(val));

export const optionalPositiveIdSchema = z
  .union([
    z.string().regex(/^[1-9]\d*$/, 'Must be a positive numeric ID string'),
    z.number().int().positive(),
  ])
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return String(val);
  });

export const nullableTrimmedString = (maxLength = 255) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .optional()
    .nullable()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null || val === '') return null;
      return val;
    });

export const optionalDateStringSchema = z
  .string()
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return val;
  })
  .refine(
    (val) => {
      if (!val) return true;
      return !Number.isNaN(Date.parse(val));
    },
    { message: 'Invalid date/datetime format' }
  );

export const companyIdParamSchema = z.object({
  companyId: positiveIdSchema,
});

export const customerIdParamSchema = z.object({
  customerId: positiveIdSchema,
});

export const idParamSchema = z.object({
  id: positiveIdSchema,
});

