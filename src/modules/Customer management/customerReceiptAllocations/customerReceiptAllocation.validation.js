import { z } from 'zod';
import { CUSTOMER_RECEIPT_ALLOCATION_SORT_FIELDS } from './customerReceiptAllocation.types.js';
import { positiveIdSchema } from '../shared/customerManagement.validation.js';

export const allocationIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const receiptIdParamSchema = z.object({
  receiptId: positiveIdSchema,
});

export const salesIdParamSchema = z.object({
  salesId: positiveIdSchema,
});

export const createAllocationSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  receipt_id: positiveIdSchema,
  sales_id: positiveIdSchema,
  allocated_amount: z.coerce
    .number()
    .positive('allocated_amount must be greater than 0'),
});

export const bulkAllocateReceiptSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  receipt_id: positiveIdSchema,
  allocations: z
    .array(
      z.object({
        sales_id: positiveIdSchema,
        allocated_amount: z.coerce
          .number()
          .positive('allocated_amount must be greater than 0'),
      })
    )
    .min(1, 'At least one invoice allocation must be provided'),
});

const sortFieldEnum = z.enum(Object.values(CUSTOMER_RECEIPT_ALLOCATION_SORT_FIELDS));

export const getAllocationsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  customer_id: positiveIdSchema.optional(),
  receipt_id: positiveIdSchema.optional(),
  sales_id: positiveIdSchema.optional(),
  sort_by: sortFieldEnum.default(CUSTOMER_RECEIPT_ALLOCATION_SORT_FIELDS.ALLOCATED_AT),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

