import { z } from 'zod';
import {
  RECEIPT_PAYMENT_METHODS,
  RECEIPT_STATUSES,
  CUSTOMER_RECEIPT_SORT_FIELDS,
} from './customerReceipt.types.js';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  optionalDateStringSchema,
} from '../shared/customerManagement.validation.js';

export const customerReceiptIdParamSchema = z.object({
  id: positiveIdSchema,
});

const allocationInputItemSchema = z.object({
  sales_id: positiveIdSchema,
  allocated_amount: z.coerce
    .number()
    .positive('allocated_amount must be greater than 0'),
});

export const createCustomerReceiptSchema = z
  .object({
    company_id: positiveIdSchema.optional(),
    companyId: positiveIdSchema.optional(),
    branch_id: optionalPositiveIdSchema.default(null),
    customer_id: positiveIdSchema,
    receipt_no: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .regex(/^[A-Za-z0-9_-]+$/, 'receipt_no may contain letters, numbers, hyphens, and underscores only')
      .transform((v) => v.toUpperCase())
      .optional(),
    receipt_date: optionalDateStringSchema,
    amount: z.coerce.number().positive('Receipt amount must be greater than 0'),
    payment_method: z
      .enum(Object.values(RECEIPT_PAYMENT_METHODS))
      .default(RECEIPT_PAYMENT_METHODS.CASH),
    reference_no: nullableTrimmedString(100),
    bank_name: nullableTrimmedString(150),
    cheque_no: nullableTrimmedString(50),
    cheque_date: optionalDateStringSchema,
    notes: nullableTrimmedString(2000),
    status: z
      .enum([RECEIPT_STATUSES.DRAFT, RECEIPT_STATUSES.POSTED])
      .default(RECEIPT_STATUSES.POSTED),
    allocations: z.array(allocationInputItemSchema).optional(),
  })
  .refine(
    (data) => {
      if (!Array.isArray(data.allocations) || data.allocations.length === 0) return true;
      const totalAllocated = data.allocations.reduce((s, a) => s + Number(a.allocated_amount), 0);
      return totalAllocated <= Number(data.amount) + 0.0001;
    },
    {
      message: 'Total allocated_amount across invoices cannot exceed receipt amount',
      path: ['allocations'],
    }
  );

export const postCustomerReceiptSchema = z.object({
  allocations: z.array(allocationInputItemSchema).optional(),
});

export const cancelCustomerReceiptSchema = z.object({
  cancellation_reason: z
    .string()
    .trim()
    .min(1, 'cancellation_reason cannot be empty')
    .max(500)
    .optional(),
  release_allocations: z.boolean().optional().default(false),
});

const sortFieldEnum = z.enum(Object.values(CUSTOMER_RECEIPT_SORT_FIELDS));

export const getCustomerReceiptsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  customer_id: positiveIdSchema.optional(),
  payment_method: z.enum(Object.values(RECEIPT_PAYMENT_METHODS)).optional(),
  status: z.enum(Object.values(RECEIPT_STATUSES)).optional(),
  from_date: optionalDateStringSchema,
  to_date: optionalDateStringSchema,
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(CUSTOMER_RECEIPT_SORT_FIELDS.RECEIPT_DATE),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

export const getCustomerReceiptStatsQuerySchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
});

