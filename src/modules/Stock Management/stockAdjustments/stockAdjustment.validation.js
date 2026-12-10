import { z } from 'zod';
import {
  STOCK_ADJUSTMENT_REASONS,
  STOCK_ADJUSTMENT_STATUSES,
  STOCK_ADJUSTMENT_ITEM_TYPES,
  STOCK_ADJUSTMENT_SORT_FIELDS,
} from './stockAdjustment.types.js';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  optionalDateStringSchema,
  positiveQtySchema,
  nonNegativeMoneySchema,
  toBool,
} from '../shared/stockManagement.validation.js';

export const stockAdjustmentIdParamSchema = z.object({
  id: positiveIdSchema,
});

const adjustmentItemSchema = z.object({
  product_id: positiveIdSchema,
  variant_id: positiveIdSchema,
  adjustment_type: z.enum(Object.values(STOCK_ADJUSTMENT_ITEM_TYPES)),
  quantity: positiveQtySchema,
  unit_cost: nonNegativeMoneySchema.default(0),
  remarks: nullableTrimmedString(1000),
});

export const createStockAdjustmentSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: optionalPositiveIdSchema.default(null),
  stock_location_id: positiveIdSchema,
  adjustment_number: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .regex(/^[A-Za-z0-9_-]+$/)
    .transform((v) => v.toUpperCase())
    .optional(),
  adjustment_date: optionalDateStringSchema,
  adjustment_reason: z.enum(Object.values(STOCK_ADJUSTMENT_REASONS)),
  remarks: nullableTrimmedString(2000),
  post_immediately: z.preprocess(toBool, z.boolean()).default(false),
  items: z.array(adjustmentItemSchema).min(1, 'At least one adjustment item is required'),
});

export const updateStockAdjustmentSchema = z
  .object({
    stock_location_id: positiveIdSchema.optional(),
    adjustment_date: optionalDateStringSchema,
    adjustment_reason: z.enum(Object.values(STOCK_ADJUSTMENT_REASONS)).optional(),
    remarks: nullableTrimmedString(2000),
    items: z.array(adjustmentItemSchema).min(1).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

const sortFieldEnum = z.enum(Object.values(STOCK_ADJUSTMENT_SORT_FIELDS));

export const getStockAdjustmentsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  stock_location_id: positiveIdSchema.optional(),
  adjustment_reason: z.enum(Object.values(STOCK_ADJUSTMENT_REASONS)).optional(),
  status: z.enum(Object.values(STOCK_ADJUSTMENT_STATUSES)).optional(),
  from_date: optionalDateStringSchema,
  to_date: optionalDateStringSchema,
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(STOCK_ADJUSTMENT_SORT_FIELDS.ADJUSTMENT_DATE),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});
