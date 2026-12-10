import { z } from 'zod';
import {
  PURCHASE_ORDER_STATUSES,
  PURCHASE_ORDER_SORT_FIELDS,
} from './purchaseOrder.types.js';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  optionalDateStringSchema,
  positiveQtySchema,
  nonNegativeMoneySchema,
} from '../shared/purchaseManagement.validation.js';

export const purchaseOrderIdParamSchema = z.object({
  id: positiveIdSchema,
});

const orderStatusEnum = z.enum(Object.values(PURCHASE_ORDER_STATUSES));

const purchaseOrderItemSchema = z.object({
  product_id: positiveIdSchema,
  variant_id: positiveIdSchema,
  unit_id: positiveIdSchema.optional(),
  sku: z.string().trim().max(100).optional(),
  product_name: z.string().trim().max(200).optional(),
  variant_name: nullableTrimmedString(200),
  ordered_quantity: positiveQtySchema,
  unit_cost: z.coerce.number().min(0, 'unit_cost cannot be negative'),
  discount_amount: nonNegativeMoneySchema.default(0),
  tax_rate: z.coerce.number().min(0).max(100).default(0),
  tax_amount: nonNegativeMoneySchema.optional(),
  line_total: nonNegativeMoneySchema.optional(),
  remarks: nullableTrimmedString(1000),
});

export const createPurchaseOrderSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: optionalPositiveIdSchema.default(null),
  supplier_id: positiveIdSchema,
  order_no: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .regex(/^[A-Za-z0-9_-]+$/)
    .transform((v) => v.toUpperCase())
    .optional(),
  order_date: optionalDateStringSchema,
  expected_delivery_date: optionalDateStringSchema,
  supplier_reference: nullableTrimmedString(100),
  order_status: z
    .enum([PURCHASE_ORDER_STATUSES.DRAFT, PURCHASE_ORDER_STATUSES.SENT, PURCHASE_ORDER_STATUSES.APPROVED])
    .default(PURCHASE_ORDER_STATUSES.DRAFT),
  discount_amount: nonNegativeMoneySchema.optional(),
  notes: nullableTrimmedString(2000),
  items: z.array(purchaseOrderItemSchema).min(1, 'At least one purchase order item is required'),
});

export const updatePurchaseOrderSchema = z
  .object({
    supplier_id: positiveIdSchema.optional(),
    order_date: optionalDateStringSchema,
    expected_delivery_date: optionalDateStringSchema,
    supplier_reference: nullableTrimmedString(100),
    discount_amount: nonNegativeMoneySchema.optional(),
    notes: nullableTrimmedString(2000),
    items: z.array(purchaseOrderItemSchema).min(1).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

const sortFieldEnum = z.enum(Object.values(PURCHASE_ORDER_SORT_FIELDS));

export const getPurchaseOrdersQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  supplier_id: positiveIdSchema.optional(),
  order_status: orderStatusEnum.optional(),
  from_date: optionalDateStringSchema,
  to_date: optionalDateStringSchema,
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(PURCHASE_ORDER_SORT_FIELDS.ORDER_DATE),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

export const getPurchaseOrderStatsQuerySchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
});
