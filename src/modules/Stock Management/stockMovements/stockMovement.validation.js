import { z } from 'zod';
import {
  STOCK_MOVEMENT_TYPES,
  STOCK_MOVEMENT_SORT_FIELDS,
} from './stockMovement.types.js';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  nonNegativeQtySchema,
  nonNegativeMoneySchema,
  optionalDateTimeStringSchema,
} from '../shared/stockManagement.validation.js';

const movementTypeEnum = z.enum(Object.values(STOCK_MOVEMENT_TYPES));

export const stockMovementIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const createStockMovementSchema = z
  .object({
    company_id: positiveIdSchema.optional(),
    companyId: positiveIdSchema.optional(),
    branch_id: optionalPositiveIdSchema.default(null),
    stock_location_id: positiveIdSchema,
    product_id: positiveIdSchema,
    variant_id: positiveIdSchema,
    movement_number: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .regex(/^[A-Za-z0-9_-]+$/)
      .transform((v) => v.toUpperCase())
      .optional(),
    movement_date: optionalDateTimeStringSchema,
    movement_type: movementTypeEnum,
    source_type: nullableTrimmedString(50),
    source_id: optionalPositiveIdSchema.default(null),
    source_item_id: optionalPositiveIdSchema.default(null),
    quantity_in: nonNegativeQtySchema.default(0),
    quantity_out: nonNegativeQtySchema.default(0),
    unit_cost: nonNegativeMoneySchema.default(0),
    remarks: nullableTrimmedString(2000),
  })
  .refine(
    (data) =>
      (data.quantity_in > 0 && data.quantity_out === 0) ||
      (data.quantity_out > 0 && data.quantity_in === 0),
    {
      message: 'Exactly one of quantity_in or quantity_out must be positive while the other is 0',
      path: ['quantity_in'],
    }
  );

const sortFieldEnum = z.enum(Object.values(STOCK_MOVEMENT_SORT_FIELDS));

export const getStockMovementsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  stock_location_id: positiveIdSchema.optional(),
  product_id: positiveIdSchema.optional(),
  variant_id: positiveIdSchema.optional(),
  movement_type: movementTypeEnum.optional(),
  source_type: z.string().trim().optional(),
  source_id: positiveIdSchema.optional(),
  from_date: optionalDateTimeStringSchema,
  to_date: optionalDateTimeStringSchema,
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(STOCK_MOVEMENT_SORT_FIELDS.MOVEMENT_DATE),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

export const getVariantStockCardQuerySchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  stock_location_id: positiveIdSchema.optional(),
  from_date: optionalDateTimeStringSchema,
  to_date: optionalDateTimeStringSchema,
});
