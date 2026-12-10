import { z } from 'zod';
import {
  STOCK_TRANSFER_STATUSES,
  STOCK_TRANSFER_SORT_FIELDS,
} from './stockTransfer.types.js';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  optionalDateStringSchema,
  positiveQtySchema,
  nonNegativeMoneySchema,
} from '../shared/stockManagement.validation.js';

export const stockTransferIdParamSchema = z.object({
  id: positiveIdSchema,
});

const transferItemSchema = z.object({
  product_id: positiveIdSchema,
  variant_id: positiveIdSchema,
  transfer_quantity: positiveQtySchema,
  unit_cost: nonNegativeMoneySchema.default(0),
  remarks: nullableTrimmedString(1000),
});

export const createStockTransferSchema = z
  .object({
    company_id: positiveIdSchema.optional(),
    companyId: positiveIdSchema.optional(),
    branch_id: optionalPositiveIdSchema.default(null),
    transfer_number: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .regex(/^[A-Za-z0-9_-]+$/)
      .transform((v) => v.toUpperCase())
      .optional(),
    transfer_date: optionalDateStringSchema,
    from_location_id: positiveIdSchema,
    to_location_id: positiveIdSchema,
    notes: nullableTrimmedString(2000),
    items: z.array(transferItemSchema).min(1, 'At least one transfer item is required'),
  })
  .refine((data) => Number(data.from_location_id) !== Number(data.to_location_id), {
    message: 'from_location_id and to_location_id must be different locations',
    path: ['to_location_id'],
  });

export const updateStockTransferSchema = z
  .object({
    transfer_date: optionalDateStringSchema,
    from_location_id: positiveIdSchema.optional(),
    to_location_id: positiveIdSchema.optional(),
    notes: nullableTrimmedString(2000),
    items: z.array(transferItemSchema).min(1).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

const receiveItemSchema = z.object({
  item_id: positiveIdSchema.optional(),
  transfer_item_id: positiveIdSchema.optional(),
  receive_quantity: positiveQtySchema,
}).refine((data) => Boolean(data.item_id || data.transfer_item_id), {
  message: 'item_id or transfer_item_id is required',
  path: ['item_id'],
});

export const receiveStockTransferSchema = z.object({
  items: z.array(receiveItemSchema).min(1).optional(),
});

const sortFieldEnum = z.enum(Object.values(STOCK_TRANSFER_SORT_FIELDS));

export const getStockTransfersQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  from_location_id: positiveIdSchema.optional(),
  to_location_id: positiveIdSchema.optional(),
  status: z.enum(Object.values(STOCK_TRANSFER_STATUSES)).optional(),
  from_date: optionalDateStringSchema,
  to_date: optionalDateStringSchema,
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(STOCK_TRANSFER_SORT_FIELDS.TRANSFER_DATE),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});
