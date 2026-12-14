import { z } from 'zod';
import {
  idParamSchema,
  positiveIdSchema,
  saleIdParamSchema,
  nonNegativeMoneySchema,
  positiveMoneySchema,
  positiveQtySchema,
  optionalTimestampSchema,
  basePaginationQuerySchema,
  stripEmptyQueryValues,
} from '../shared/pos.validation.js';
import {
  SALES_RETURN_REASONS,
  SALES_RETURN_SETTLEMENT_TYPES,
  SALES_RETURN_STATUSES,
  STOCK_DISPOSITIONS,
} from './salesReturn.types.js';

export const salesReturnIdParamSchema = idParamSchema;
export const salesReturnSaleParamSchema = saleIdParamSchema;

export const salesReturnItemInputSchema = z.object({
  original_sale_item_id: positiveIdSchema,
  return_quantity: positiveQtySchema,
  stock_disposition: z.enum(Object.values(STOCK_DISPOSITIONS)).optional().default(STOCK_DISPOSITIONS.RESALABLE),
  remarks: z.string().trim().max(500).nullable().optional(),
});

export const salesReturnRefundInputSchema = z.object({
  payment_method_id: positiveIdSchema,
  refund_number: z.string().trim().min(1).max(50).optional(),
  refund_date: optionalTimestampSchema,
  refund_amount: positiveMoneySchema,
  reference_number: z.string().trim().max(100).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const createSalesReturnSchema = z.object({
  company_id: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  original_sale_id: positiveIdSchema,
  stock_location_id: positiveIdSchema.optional(),
  return_number: z.string().trim().min(1).max(50).optional(),
  return_date: optionalTimestampSchema,
  return_reason: z.enum(Object.values(SALES_RETURN_REASONS)).optional().default(SALES_RETURN_REASONS.OTHER),
  settlement_type: z
    .enum(Object.values(SALES_RETURN_SETTLEMENT_TYPES))
    .optional()
    .default(SALES_RETURN_SETTLEMENT_TYPES.REFUND),
  status: z.enum([SALES_RETURN_STATUSES.DRAFT, SALES_RETURN_STATUSES.POSTED]).optional().default(SALES_RETURN_STATUSES.POSTED),
  notes: z.string().trim().max(2000).nullable().optional(),
  items: z.array(salesReturnItemInputSchema).min(1, 'At least one return item is required'),
  refunds: z.array(salesReturnRefundInputSchema).optional().default([]),
});

export const updateSalesReturnSchema = z
  .object({
    stock_location_id: positiveIdSchema.optional(),
    return_date: optionalTimestampSchema,
    return_reason: z.enum(Object.values(SALES_RETURN_REASONS)).optional(),
    settlement_type: z.enum(Object.values(SALES_RETURN_SETTLEMENT_TYPES)).optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
    items: z.array(salesReturnItemInputSchema).min(1).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update sales return',
  });

export const postSalesReturnSchema = z.object({
  refunds: z.array(salesReturnRefundInputSchema).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});

export const addSalesReturnRefundSchema = z.object({
  refunds: z.array(salesReturnRefundInputSchema).min(1, 'At least one refund entry is required'),
});

export const getSalesReturnsQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema.extend({
    original_sale_id: positiveIdSchema.optional(),
    customer_id: positiveIdSchema.optional(),
    settlement_type: z.enum(Object.values(SALES_RETURN_SETTLEMENT_TYPES)).optional(),
    status: z.enum(Object.values(SALES_RETURN_STATUSES)).optional(),
    from_date: optionalTimestampSchema,
    to_date: optionalTimestampSchema,
  })
);

export const emptyMoneyZeroSchema = nonNegativeMoneySchema;
