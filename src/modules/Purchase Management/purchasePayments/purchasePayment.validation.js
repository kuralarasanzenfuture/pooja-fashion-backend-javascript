import { z } from 'zod';
import {
  PURCHASE_PAYMENT_METHODS,
  PURCHASE_PAYMENT_STATUSES,
  PURCHASE_PAYMENT_SORT_FIELDS,
} from './purchasePayment.types.js';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  optionalDateStringSchema,
} from '../shared/purchaseManagement.validation.js';

export const purchasePaymentIdParamSchema = z.object({
  id: positiveIdSchema,
});

const methodEnum = z.enum(Object.values(PURCHASE_PAYMENT_METHODS));
const statusEnum = z.enum(Object.values(PURCHASE_PAYMENT_STATUSES));

const inlineAllocationSchema = z.object({
  purchase_invoice_id: positiveIdSchema,
  allocated_amount: z.coerce.number().positive('allocated_amount must be greater than 0'),
});

export const createPurchasePaymentSchema = z
  .object({
    company_id: positiveIdSchema.optional(),
    companyId: positiveIdSchema.optional(),
    branch_id: optionalPositiveIdSchema.default(null),
    supplier_id: positiveIdSchema,
    payment_number: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .regex(/^[A-Za-z0-9_-]+$/)
      .transform((v) => v.toUpperCase())
      .optional(),
    payment_date: optionalDateStringSchema,
    payment_method: methodEnum,
    amount: z.coerce.number().positive('Payment amount must be greater than 0'),
    reference_number: nullableTrimmedString(100),
    bank_account_id: optionalPositiveIdSchema.default(null),
    status: z
      .enum([PURCHASE_PAYMENT_STATUSES.DRAFT, PURCHASE_PAYMENT_STATUSES.POSTED])
      .default(PURCHASE_PAYMENT_STATUSES.POSTED),
    notes: nullableTrimmedString(2000),
    allocations: z.array(inlineAllocationSchema).optional(),
  })
  .refine(
    (data) => {
      if (!data.allocations || data.allocations.length === 0) return true;
      const sum = data.allocations.reduce((s, a) => s + Number(a.allocated_amount || 0), 0);
      return sum <= Number(data.amount) && data.status === PURCHASE_PAYMENT_STATUSES.POSTED;
    },
    {
      message:
        'Inline allocations require status="posted" and total allocated_amount cannot exceed payment amount',
      path: ['allocations'],
    }
  );

export const postPurchasePaymentSchema = z.object({
  allocations: z.array(inlineAllocationSchema).optional(),
});

const sortFieldEnum = z.enum(Object.values(PURCHASE_PAYMENT_SORT_FIELDS));

export const getPurchasePaymentsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  supplier_id: positiveIdSchema.optional(),
  payment_method: methodEnum.optional(),
  status: statusEnum.optional(),
  from_date: optionalDateStringSchema,
  to_date: optionalDateStringSchema,
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(PURCHASE_PAYMENT_SORT_FIELDS.PAYMENT_DATE),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

export const getPurchasePaymentStatsQuerySchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
});
