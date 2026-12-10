import { z } from 'zod';
import {
  GOODS_RECEIPT_STATUSES,
  GOODS_RECEIPT_SORT_FIELDS,
} from './goodsReceipt.types.js';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  optionalDateStringSchema,
  positiveQtySchema,
  nonNegativeQtySchema,
  nonNegativeMoneySchema,
  toBool,
} from '../shared/purchaseManagement.validation.js';

export const goodsReceiptIdParamSchema = z.object({
  id: positiveIdSchema,
});

const grnItemSchema = z
  .object({
    purchase_order_item_id: optionalPositiveIdSchema.default(null),
    product_id: positiveIdSchema,
    variant_id: positiveIdSchema,
    unit_id: positiveIdSchema.optional(),
    received_quantity: positiveQtySchema,
    accepted_quantity: nonNegativeQtySchema.optional(),
    rejected_quantity: nonNegativeQtySchema.default(0),
    unit_cost: nonNegativeMoneySchema.default(0),
    rejection_reason: nullableTrimmedString(1000),
  })
  .refine(
    (item) => {
      const rejected = Number(item.rejected_quantity || 0);
      const accepted =
        item.accepted_quantity !== undefined
          ? Number(item.accepted_quantity)
          : Number(item.received_quantity) - rejected;
      return accepted >= 0 && accepted + rejected <= Number(item.received_quantity);
    },
    {
      message: 'accepted_quantity + rejected_quantity cannot exceed received_quantity',
      path: ['accepted_quantity'],
    }
  );

export const createGoodsReceiptSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: optionalPositiveIdSchema.default(null),
  supplier_id: positiveIdSchema,
  purchase_order_id: optionalPositiveIdSchema.default(null),
  stock_location_id: positiveIdSchema,
  grn_number: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .regex(/^[A-Za-z0-9_-]+$/)
    .transform((v) => v.toUpperCase())
    .optional(),
  receipt_date: optionalDateStringSchema,
  supplier_delivery_reference: nullableTrimmedString(100),
  notes: nullableTrimmedString(2000),
  post_immediately: z.preprocess(toBool, z.boolean()).default(false),
  items: z.array(grnItemSchema).min(1, 'At least one goods receipt item is required'),
});

export const updateGoodsReceiptSchema = z
  .object({
    purchase_order_id: optionalPositiveIdSchema,
    stock_location_id: positiveIdSchema.optional(),
    receipt_date: optionalDateStringSchema,
    supplier_delivery_reference: nullableTrimmedString(100),
    notes: nullableTrimmedString(2000),
    items: z.array(grnItemSchema).min(1).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

const sortFieldEnum = z.enum(Object.values(GOODS_RECEIPT_SORT_FIELDS));

export const getGoodsReceiptsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  supplier_id: positiveIdSchema.optional(),
  purchase_order_id: positiveIdSchema.optional(),
  stock_location_id: positiveIdSchema.optional(),
  status: z.enum(Object.values(GOODS_RECEIPT_STATUSES)).optional(),
  from_date: optionalDateStringSchema,
  to_date: optionalDateStringSchema,
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(GOODS_RECEIPT_SORT_FIELDS.RECEIPT_DATE),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});
