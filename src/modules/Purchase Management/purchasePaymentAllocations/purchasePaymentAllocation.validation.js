import { z } from 'zod';
import { PURCHASE_PAYMENT_ALLOCATION_SORT_FIELDS } from './purchasePaymentAllocation.types.js';
import {
  positiveIdSchema,
} from '../shared/purchaseManagement.validation.js';

export const purchasePaymentAllocationIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const createPurchasePaymentAllocationSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  purchase_payment_id: positiveIdSchema,
  purchase_invoice_id: positiveIdSchema,
  allocated_amount: z.coerce.number().positive('allocated_amount must be greater than 0'),
});

export const bulkAllocatePurchasePaymentSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  purchase_payment_id: positiveIdSchema,
  allocations: z
    .array(
      z.object({
        purchase_invoice_id: positiveIdSchema,
        allocated_amount: z.coerce.number().positive('allocated_amount must be greater than 0'),
      })
    )
    .min(1, 'At least one allocation item is required'),
});

const sortFieldEnum = z.enum(Object.values(PURCHASE_PAYMENT_ALLOCATION_SORT_FIELDS));

export const getPurchasePaymentAllocationsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  purchase_payment_id: positiveIdSchema.optional(),
  purchase_invoice_id: positiveIdSchema.optional(),
  supplier_id: positiveIdSchema.optional(),
  sort_by: sortFieldEnum.default(PURCHASE_PAYMENT_ALLOCATION_SORT_FIELDS.CREATED_AT),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});
