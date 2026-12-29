import { z } from 'zod';
import {
  positiveIdSchema,
  optionalDateOnlySchema,
  stripEmptyQueryValues,
  toOptionalBool,
} from '../../employeeManagement/shared/employeeManagement.validation.js';
import {
  DEFAULT_ANALYSIS_TIMEZONE,
  DEFAULT_ANALYSIS_DAYS,
} from './analysis.types.js';

const withDateRangeValidation = (schema) =>
  schema.refine((q) => !q.from_date || !q.to_date || q.to_date >= q.from_date, {
    message: 'to_date must be greater than or equal to from_date',
    path: ['to_date'],
  });

const commonShape = {
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  from_date: optionalDateOnlySchema,
  to_date: optionalDateOnlySchema,
  days: z.coerce.number().int().min(1).max(730).optional().default(DEFAULT_ANALYSIS_DAYS),
  limit: z.coerce.number().int().min(1).max(200).optional().default(20),
  page: z.coerce.number().int().min(1).optional().default(1),
  search: z.string().trim().max(150).optional(),
  timezone: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .refine((tz) => {
      try {
        Intl.DateTimeFormat(undefined, { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, 'Invalid IANA timezone')
    .optional()
    .default(DEFAULT_ANALYSIS_TIMEZONE),
};

export const baseAnalysisQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  withDateRangeValidation(z.object({ ...commonShape }))
);

export const salesAnalysisQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  withDateRangeValidation(
    z.object({
      ...commonShape,
      granularity: z.enum(['day', 'week', 'month']).optional().default('day'),
      sale_type: z.enum(['all', 'pos', 'invoice']).optional().default('all'),
    })
  )
);

export const productAnalysisQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  withDateRangeValidation(
    z.object({
      ...commonShape,
      category_id: positiveIdSchema.optional(),
      brand_id: positiveIdSchema.optional(),
      color_id: positiveIdSchema.optional(),
      material_id: positiveIdSchema.optional(),
      abc_class: z.enum(['all', 'A', 'B', 'C']).optional().default('all'),
    })
  )
);

export const inventoryAnalysisQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  withDateRangeValidation(
    z.object({
      ...commonShape,
      stock_location_id: positiveIdSchema.optional(),
      category_id: positiveIdSchema.optional(),
      brand_id: positiveIdSchema.optional(),
      threshold: z.coerce.number().min(0).max(100000).optional().default(10),
      overstock_days: z.coerce.number().int().min(1).max(730).optional().default(120),
    })
  )
);

export const customerAnalysisQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  withDateRangeValidation(
    z.object({
      ...commonShape,
      customer_group_id: positiveIdSchema.optional(),
      customer_type: z.enum(['all', 'individual', 'business']).optional().default('all'),
      inactive_days: z.coerce.number().int().min(1).max(730).optional().default(60),
      include_walkin: z.preprocess(toOptionalBool, z.boolean()).optional().default(true),
    })
  )
);

export const supplierAnalysisQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  withDateRangeValidation(
    z.object({
      ...commonShape,
      supplier_group_id: positiveIdSchema.optional(),
      supplier_id: positiveIdSchema.optional(),
    })
  )
);

export const profitAnalysisQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  withDateRangeValidation(
    z.object({
      ...commonShape,
      category_id: positiveIdSchema.optional(),
      brand_id: positiveIdSchema.optional(),
      granularity: z.enum(['day', 'month']).optional().default('month'),
    })
  )
);
