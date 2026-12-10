import { z } from 'zod';
import {
  PURCHASE_INVOICE_STATUSES,
  PURCHASE_INVOICE_SORT_FIELDS,
} from './purchaseInvoice.types.js';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  optionalDateStringSchema,
  positiveQtySchema,
  nonNegativeMoneySchema,
  toBool,
  toOptionalBool,
} from '../shared/purchaseManagement.validation.js';

export const purchaseInvoiceIdParamSchema = z.object({
  id: positiveIdSchema,
});

const invoiceItemSchema = z.object({
  goods_receipt_item_id: optionalPositiveIdSchema.default(null),
  product_id: positiveIdSchema,
  variant_id: positiveIdSchema,
  unit_id: positiveIdSchema.optional(),
  sku_snapshot: nullableTrimmedString(100),
  product_name_snapshot: nullableTrimmedString(200),
  variant_name_snapshot: nullableTrimmedString(200),
  quantity: positiveQtySchema,
  unit_cost: nonNegativeMoneySchema.default(0),
  discount_amount: nonNegativeMoneySchema.default(0),
  taxable_amount: nonNegativeMoneySchema.optional(),
  cgst_amount: nonNegativeMoneySchema.default(0),
  sgst_amount: nonNegativeMoneySchema.default(0),
  igst_amount: nonNegativeMoneySchema.default(0),
  line_total: nonNegativeMoneySchema.optional(),
});

export const createPurchaseInvoiceSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: optionalPositiveIdSchema.default(null),
  supplier_id: positiveIdSchema,
  purchase_order_id: optionalPositiveIdSchema.default(null),
  goods_receipt_id: optionalPositiveIdSchema.default(null),
  invoice_number: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .regex(/^[A-Za-z0-9_-]+$/)
    .transform((v) => v.toUpperCase())
    .optional(),
  supplier_invoice_number: z.preprocess(
    (v) => (typeof v === 'string' && v.trim() === '' ? undefined : v),
    z.string().trim().min(1).max(100).optional()
  ),
  invoice_date: z
    .string()
    .trim()
    .refine((v) => !Number.isNaN(Date.parse(v)), 'Valid invoice_date is required'),
  due_date: optionalDateStringSchema,
  discount_amount: nonNegativeMoneySchema.optional(),
  cess_amount: nonNegativeMoneySchema.default(0),
  freight_amount: nonNegativeMoneySchema.default(0),
  other_charges: nonNegativeMoneySchema.default(0),
  round_off: z.coerce.number().default(0),
  notes: nullableTrimmedString(2000),
  post_immediately: z.preprocess(toBool, z.boolean()).default(false),
  items: z.array(invoiceItemSchema).min(1, 'At least one purchase invoice item is required'),
});

export const updatePurchaseInvoiceSchema = z
  .object({
    purchase_order_id: optionalPositiveIdSchema,
    goods_receipt_id: optionalPositiveIdSchema,
    supplier_invoice_number: z.string().trim().min(1).max(100).optional(),
    invoice_date: optionalDateStringSchema,
    due_date: optionalDateStringSchema,
    discount_amount: nonNegativeMoneySchema.optional(),
    cess_amount: nonNegativeMoneySchema.optional(),
    freight_amount: nonNegativeMoneySchema.optional(),
    other_charges: nonNegativeMoneySchema.optional(),
    round_off: z.coerce.number().optional(),
    notes: nullableTrimmedString(2000),
    items: z.array(invoiceItemSchema).min(1).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

const sortFieldEnum = z.enum(Object.values(PURCHASE_INVOICE_SORT_FIELDS));

export const getPurchaseInvoicesQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  supplier_id: positiveIdSchema.optional(),
  purchase_order_id: positiveIdSchema.optional(),
  goods_receipt_id: positiveIdSchema.optional(),
  status: z.enum(Object.values(PURCHASE_INVOICE_STATUSES)).optional(),
  only_unpaid: z.preprocess(toOptionalBool, z.boolean().optional()).optional(),
  from_date: optionalDateStringSchema,
  to_date: optionalDateStringSchema,
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(PURCHASE_INVOICE_SORT_FIELDS.INVOICE_DATE),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});
