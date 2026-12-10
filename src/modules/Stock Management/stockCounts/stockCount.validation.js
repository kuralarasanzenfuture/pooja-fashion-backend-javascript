import { z } from 'zod';
import {
  STOCK_COUNT_STATUSES,
  STOCK_COUNT_SORT_FIELDS,
} from './stockCount.types.js';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  optionalDateStringSchema,
  nonNegativeQtySchema,
  nonNegativeMoneySchema,
  toBool,
} from '../shared/stockManagement.validation.js';

export const stockCountIdParamSchema = z.object({
  id: positiveIdSchema,
});

const countItemInputSchema = z.object({
  product_id: positiveIdSchema,
  variant_id: positiveIdSchema,
  system_quantity: z.coerce.number().optional(),
  counted_quantity: nonNegativeQtySchema.default(0),
  unit_cost: nonNegativeMoneySchema.optional(),
  remarks: nullableTrimmedString(1000),
});

export const createStockCountSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: optionalPositiveIdSchema.default(null),
  stock_location_id: positiveIdSchema,
  count_number: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .regex(/^[A-Za-z0-9_-]+$/)
    .transform((v) => v.toUpperCase())
    .optional(),
  count_date: optionalDateStringSchema,
  notes: nullableTrimmedString(2000),
  populate_from_location: z.preprocess(toBool, z.boolean()).default(false),
  items: z.array(countItemInputSchema).optional(),
});

export const updateStockCountSchema = z
  .object({
    count_date: optionalDateStringSchema,
    notes: nullableTrimmedString(2000),
    items: z.array(countItemInputSchema).min(1).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

const completeCountItemSchema = z.object({
  item_id: positiveIdSchema.optional(),
  variant_id: positiveIdSchema.optional(),
  counted_quantity: nonNegativeQtySchema,
  remarks: nullableTrimmedString(1000),
}).refine((data) => Boolean(data.item_id || data.variant_id), {
  message: 'item_id or variant_id is required',
  path: ['item_id'],
});

export const completeStockCountSchema = z.object({
  items: z.array(completeCountItemSchema).optional(),
});

const sortFieldEnum = z.enum(Object.values(STOCK_COUNT_SORT_FIELDS));

export const getStockCountsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  stock_location_id: positiveIdSchema.optional(),
  status: z.enum(Object.values(STOCK_COUNT_STATUSES)).optional(),
  from_date: optionalDateStringSchema,
  to_date: optionalDateStringSchema,
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(STOCK_COUNT_SORT_FIELDS.COUNT_DATE),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});
