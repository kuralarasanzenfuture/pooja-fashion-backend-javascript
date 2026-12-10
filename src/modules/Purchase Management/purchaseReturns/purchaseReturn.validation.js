import { z } from 'zod';
import {
  PURCHASE_RETURN_SETTLEMENT_TYPES,
  PURCHASE_RETURN_STATUSES,
  PURCHASE_RETURN_SORT_FIELDS,
} from './purchaseReturn.types.js';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  optionalDateStringSchema,
  positiveQtySchema,
  nonNegativeMoneySchema,
  toBool,
} from '../shared/purchaseManagement.validation.js';

export const purchaseReturnIdParamSchema = z.object({
  id: positiveIdSchema,
});

const settlementEnum = z.enum(Object.values(PURCHASE_RETURN_SETTLEMENT_TYPES));
const statusEnum = z.enum(Object.values(PURCHASE_RETURN_STATUSES));

const returnItemSchema = z.object({
  purchase_invoice_item_id: positiveIdSchema,
  product_id: positiveIdSchema.optional(),
  variant_id: positiveIdSchema.optional(),
  quantity: positiveQtySchema,
  unit_cost: nonNegativeMoneySchema.optional(),
  tax_amount: nonNegativeMoneySchema.optional(),
  line_total: nonNegativeMoneySchema.optional(),
});

export const createPurchaseReturnSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: optionalPositiveIdSchema.default(null),
  supplier_id: positiveIdSchema.optional(),
  purchase_invoice_id: positiveIdSchema,
  return_number: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .regex(/^[A-Za-z0-9_-]+$/)
    .transform((v) => v.toUpperCase())
    .optional(),
  supplier_credit_note_number: nullableTrimmedString(100),
  return_date: optionalDateStringSchema,
  reason: nullableTrimmedString(2000),
  settlement_type: settlementEnum.default(PURCHASE_RETURN_SETTLEMENT_TYPES.SUPPLIER_CREDIT),
  stock_location_id: optionalPositiveIdSchema.default(null),
  deduct_stock: z.preprocess(toBool, z.boolean()).default(true),
  post_immediately: z.preprocess(toBool, z.boolean()).default(false),
  items: z.array(returnItemSchema).min(1, 'At least one purchase return item is required'),
});

export const updatePurchaseReturnSchema = z
  .object({
    supplier_credit_note_number: nullableTrimmedString(100),
    return_date: optionalDateStringSchema,
    reason: nullableTrimmedString(2000),
    settlement_type: settlementEnum.optional(),
    items: z.array(returnItemSchema).min(1).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const postPurchaseReturnSchema = z.object({
  stock_location_id: optionalPositiveIdSchema.default(null),
  deduct_stock: z.preprocess(toBool, z.boolean()).default(true),
});

const sortFieldEnum = z.enum(Object.values(PURCHASE_RETURN_SORT_FIELDS));

export const getPurchaseReturnsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  supplier_id: positiveIdSchema.optional(),
  purchase_invoice_id: positiveIdSchema.optional(),
  settlement_type: settlementEnum.optional(),
  status: statusEnum.optional(),
  from_date: optionalDateStringSchema,
  to_date: optionalDateStringSchema,
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(PURCHASE_RETURN_SORT_FIELDS.RETURN_DATE),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});
