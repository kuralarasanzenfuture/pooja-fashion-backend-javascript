import { z } from 'zod';
import {
  STOCK_LOCATION_TYPES,
  STOCK_LOCATION_SORT_FIELDS,
} from './stockLocation.types.js';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  toBool,
  toOptionalBool,
} from '../shared/stockManagement.validation.js';

const locationTypeEnum = z.enum(Object.values(STOCK_LOCATION_TYPES));

export const stockLocationIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const createStockLocationSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: optionalPositiveIdSchema.default(null),
  location_code: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .regex(/^[A-Za-z0-9_-]+$/, 'location_code may contain letters, numbers, hyphens, and underscores only')
    .transform((v) => v.toUpperCase())
    .optional(),
  location_name: z.string().trim().min(1, 'location_name is required').max(150),
  location_type: locationTypeEnum,
  description: nullableTrimmedString(2000),
  is_default: z.preprocess(toBool, z.boolean()).default(false),
  is_active: z.preprocess(toBool, z.boolean()).default(true),
});

export const updateStockLocationSchema = z
  .object({
    location_code: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .regex(/^[A-Za-z0-9_-]+$/)
      .transform((v) => v.toUpperCase())
      .optional(),
    location_name: z.string().trim().min(1).max(150).optional(),
    location_type: locationTypeEnum.optional(),
    description: nullableTrimmedString(2000),
    is_default: z.preprocess(
      (v) => (v === undefined ? undefined : toBool(v)),
      z.boolean().optional()
    ),
    is_active: z.preprocess(
      (v) => (v === undefined ? undefined : toBool(v)),
      z.boolean().optional()
    ),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const updateStockLocationStatusSchema = z.object({
  is_active: z.preprocess(toBool, z.boolean({ required_error: 'is_active is required' })),
});

export const seedDefaultStockLocationsSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: optionalPositiveIdSchema.default(null),
});

const sortFieldEnum = z.enum(Object.values(STOCK_LOCATION_SORT_FIELDS));

export const getStockLocationsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  location_type: locationTypeEnum.optional(),
  is_active: z.preprocess(toOptionalBool, z.boolean().optional()).optional(),
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(STOCK_LOCATION_SORT_FIELDS.ID),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('asc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

export const getAllStockLocationsQuerySchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  location_type: locationTypeEnum.optional(),
  is_active: z.preprocess(toOptionalBool, z.boolean().optional()).optional(),
  search: z.string().trim().optional(),
});

export const getStockLocationStatsQuerySchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
});
