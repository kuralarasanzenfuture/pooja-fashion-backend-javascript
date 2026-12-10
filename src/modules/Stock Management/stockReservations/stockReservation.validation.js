import { z } from 'zod';
import {
  STOCK_RESERVATION_STATUSES,
  STOCK_RESERVATION_SORT_FIELDS,
} from './stockReservation.types.js';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  positiveQtySchema,
  nonNegativeMoneySchema,
  optionalDateTimeStringSchema,
  toBool,
} from '../shared/stockManagement.validation.js';

export const stockReservationIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const createStockReservationSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: optionalPositiveIdSchema.default(null),
  stock_location_id: positiveIdSchema,
  product_id: positiveIdSchema,
  variant_id: positiveIdSchema,
  reservation_number: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .regex(/^[A-Za-z0-9_-]+$/)
    .transform((v) => v.toUpperCase())
    .optional(),
  reference_type: nullableTrimmedString(40),
  reference_id: optionalPositiveIdSchema.default(null),
  reserved_quantity: positiveQtySchema,
  expires_at: optionalDateTimeStringSchema,
  remarks: nullableTrimmedString(2000),
});

export const convertStockReservationSchema = z.object({
  deduct_stock: z.preprocess(toBool, z.boolean()).default(true),
  unit_cost: nonNegativeMoneySchema.default(0),
  remarks: nullableTrimmedString(1000),
});

const sortFieldEnum = z.enum(Object.values(STOCK_RESERVATION_SORT_FIELDS));

export const getStockReservationsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  stock_location_id: positiveIdSchema.optional(),
  product_id: positiveIdSchema.optional(),
  variant_id: positiveIdSchema.optional(),
  reference_type: z.string().trim().optional(),
  reference_id: positiveIdSchema.optional(),
  status: z.enum(Object.values(STOCK_RESERVATION_STATUSES)).optional(),
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(STOCK_RESERVATION_SORT_FIELDS.CREATED_AT),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});
