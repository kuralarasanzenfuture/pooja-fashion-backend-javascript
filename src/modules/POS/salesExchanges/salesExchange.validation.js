import { z } from 'zod';
import {
  idParamSchema,
  positiveIdSchema,
  optionalPositiveIdSchema,
  nonNegativeMoneySchema,
  optionalSignedMoneySchema,
  positiveQtySchema,
  optionalTimestampSchema,
  basePaginationQuerySchema,
  stripEmptyQueryValues,
} from '../shared/pos.validation.js';
import { saleItemInputSchema, salePaymentInputSchema } from '../sales/sale.validation.js';
import { salesReturnItemInputSchema, salesReturnRefundInputSchema } from '../salesReturns/salesReturn.validation.js';
import { SALES_RETURN_REASONS } from '../salesReturns/salesReturn.types.js';
import { SALES_EXCHANGE_STATUSES, EXCHANGE_DIFFERENCE_SETTLEMENTS } from './salesExchange.types.js';

export const salesExchangeIdParamSchema = idParamSchema;

export const exchangeItemMapInputSchema = z.object({
  sales_return_item_id: positiveIdSchema,
  replacement_sale_item_id: optionalPositiveIdSchema,
  returned_quantity: positiveQtySchema,
  replacement_quantity: z.coerce.number().min(0).default(0),
});

export const createSalesExchangeSchema = z
  .object({
    company_id: positiveIdSchema.optional(),
    branch_id: positiveIdSchema.optional(),
    exchange_number: z.string().trim().min(1).max(50).optional(),
    exchange_date: optionalTimestampSchema,

    // Link existing return OR create one inline
    sales_return_id: positiveIdSchema.optional(),
    original_sale_id: positiveIdSchema.optional(),
    stock_location_id: positiveIdSchema.optional(),
    return_reason: z.enum(Object.values(SALES_RETURN_REASONS)).optional().default(SALES_RETURN_REASONS.WRONG_SIZE),
    return_items: z.array(salesReturnItemInputSchema).min(1).optional(),

    // Link existing replacement sale OR create one inline
    replacement_sale_id: optionalPositiveIdSchema,
    pos_register_id: optionalPositiveIdSchema,
    pos_session_id: optionalPositiveIdSchema,
    replacement_items: z.array(saleItemInputSchema).min(1).optional(),
    bill_discount_amount: nonNegativeMoneySchema.optional().default(0),
    cess_amount: nonNegativeMoneySchema.optional().default(0),
    round_off: optionalSignedMoneySchema,

    // Settlement for positive difference (customer pays) OR negative difference (customer receives refund/credit)
    payments: z.array(salePaymentInputSchema).optional().default([]),
    refunds: z.array(salesReturnRefundInputSchema).optional().default([]),
    difference_settlement: z
      .enum(Object.values(EXCHANGE_DIFFERENCE_SETTLEMENTS))
      .optional()
      .default(EXCHANGE_DIFFERENCE_SETTLEMENTS.AUTO),

    exchange_items: z.array(exchangeItemMapInputSchema).optional(),
    status: z
      .enum([SALES_EXCHANGE_STATUSES.DRAFT, SALES_EXCHANGE_STATUSES.POSTED])
      .optional()
      .default(SALES_EXCHANGE_STATUSES.POSTED),
    notes: z.string().trim().max(2000).nullable().optional(),
  })
  .refine(
    (data) => Boolean(data.sales_return_id || (data.original_sale_id && data.return_items?.length)),
    {
      message: 'Provide either sales_return_id or (original_sale_id with return_items)',
    }
  );

export const postSalesExchangeSchema = z.object({
  payments: z.array(salePaymentInputSchema).optional().default([]),
  refunds: z.array(salesReturnRefundInputSchema).optional().default([]),
  difference_settlement: z
    .enum(Object.values(EXCHANGE_DIFFERENCE_SETTLEMENTS))
    .optional()
    .default(EXCHANGE_DIFFERENCE_SETTLEMENTS.AUTO),
  pos_session_id: optionalPositiveIdSchema,
  notes: z.string().trim().max(2000).nullable().optional(),
});

export const getSalesExchangesQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema.extend({
    sales_return_id: positiveIdSchema.optional(),
    replacement_sale_id: positiveIdSchema.optional(),
    status: z.enum(Object.values(SALES_EXCHANGE_STATUSES)).optional(),
    from_date: optionalTimestampSchema,
    to_date: optionalTimestampSchema,
  })
);
