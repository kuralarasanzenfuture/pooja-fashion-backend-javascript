import { z } from 'zod';
import {
  idParamSchema,
  positiveIdSchema,
  optionalPositiveIdSchema,
  nonNegativeMoneySchema,
  positiveMoneySchema,
  optionalSignedMoneySchema,
  nonNegativeRateSchema,
  positiveQtySchema,
  optionalTimestampSchema,
  basePaginationQuerySchema,
  stripEmptyQueryValues,
} from '../shared/pos.validation.js';
import { SALE_TYPES, SALE_STATUSES } from './sale.types.js';

export const saleIdParamSchema = idParamSchema;

export const saleLookupParamSchema = z.object({
  number: z.string().trim().min(1, 'Sale or invoice number is required').max(60),
});

export const saleItemInputSchema = z
  .object({
    product_id: positiveIdSchema.optional(),
    variant_id: positiveIdSchema.optional(),
    barcode: z.string().trim().min(1).max(100).optional(),
    sku: z.string().trim().min(1).max(100).optional(),
    unit_id: positiveIdSchema.optional(),
    quantity: positiveQtySchema,
    unit_price: nonNegativeMoneySchema.optional(),
    unit_cost: nonNegativeMoneySchema.optional(),
    discount_amount: nonNegativeMoneySchema.optional().default(0),
    cgst_rate: nonNegativeRateSchema.optional(),
    cgst_amount: nonNegativeMoneySchema.optional(),
    sgst_rate: nonNegativeRateSchema.optional(),
    sgst_amount: nonNegativeMoneySchema.optional(),
    igst_rate: nonNegativeRateSchema.optional(),
    igst_amount: nonNegativeMoneySchema.optional(),
    sku_snapshot: z.string().trim().max(100).nullable().optional(),
    barcode_snapshot: z.string().trim().max(100).nullable().optional(),
    product_name_snapshot: z.string().trim().max(200).optional(),
    variant_name_snapshot: z.string().trim().max(200).nullable().optional(),
  })
  .refine((item) => Boolean(item.variant_id || item.barcode || item.sku), {
    message: 'Each item must provide variant_id, barcode, or sku',
  });

export const salePaymentInputSchema = z.object({
  payment_method_id: positiveIdSchema,
  payment_number: z.string().trim().min(1).max(50).optional(),
  payment_date: optionalTimestampSchema,
  amount: positiveMoneySchema,
  reference_number: z.string().trim().max(100).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const createSaleSchema = z.object({
  company_id: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  pos_register_id: optionalPositiveIdSchema,
  pos_session_id: optionalPositiveIdSchema,
  stock_location_id: positiveIdSchema.optional(),
  customer_id: optionalPositiveIdSchema,
  sale_number: z.string().trim().min(1).max(50).optional(),
  invoice_number: z.string().trim().min(1).max(50).optional(),
  sale_type: z.enum(Object.values(SALE_TYPES)).optional().default(SALE_TYPES.POS),
  sale_date: optionalTimestampSchema,
  status: z.enum([SALE_STATUSES.DRAFT, SALE_STATUSES.HELD, SALE_STATUSES.POSTED]).optional().default(SALE_STATUSES.POSTED),
  customer_name_snapshot: z.string().trim().max(200).nullable().optional(),
  customer_phone_snapshot: z.string().trim().max(30).nullable().optional(),
  bill_discount_amount: nonNegativeMoneySchema.optional().default(0),
  cess_amount: nonNegativeMoneySchema.optional().default(0),
  round_off: optionalSignedMoneySchema,
  notes: z.string().trim().max(2000).nullable().optional(),
  items: z.array(saleItemInputSchema).min(1, 'At least one sale item is required'),
  payments: z.array(salePaymentInputSchema).optional().default([]),
});

export const updateSaleSchema = z
  .object({
    pos_register_id: optionalPositiveIdSchema,
    pos_session_id: optionalPositiveIdSchema,
    stock_location_id: positiveIdSchema.optional(),
    customer_id: optionalPositiveIdSchema,
    sale_type: z.enum(Object.values(SALE_TYPES)).optional(),
    sale_date: optionalTimestampSchema,
    customer_name_snapshot: z.string().trim().max(200).nullable().optional(),
    customer_phone_snapshot: z.string().trim().max(30).nullable().optional(),
    bill_discount_amount: nonNegativeMoneySchema.optional(),
    cess_amount: nonNegativeMoneySchema.optional(),
    round_off: optionalSignedMoneySchema.optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
    items: z.array(saleItemInputSchema).min(1).optional(),
    payments: z.array(salePaymentInputSchema).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update the sale',
  });

export const postSaleSchema = z.object({
  invoice_number: z.string().trim().min(1).max(50).optional(),
  pos_session_id: optionalPositiveIdSchema,
  payments: z.array(salePaymentInputSchema).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});

export const addSalePaymentsSchema = z.object({
  pos_session_id: optionalPositiveIdSchema,
  payments: z.array(salePaymentInputSchema).min(1, 'At least one payment entry is required'),
});

export const cancelSaleSchema = z.object({
  cancellation_reason: z.string().trim().max(1000).nullable().optional(),
});

export const catalogLookupQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  z.object({
    company_id: positiveIdSchema.optional(),
    companyId: positiveIdSchema.optional(),
    branch_id: positiveIdSchema.optional(),
    stock_location_id: positiveIdSchema.optional(),
    q: z.string().trim().min(1, 'Search term or barcode is required').max(150),
    price_type: z.enum(['RETAIL', 'WHOLESALE', 'SPECIAL', 'ONLINE']).optional().default('RETAIL'),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
);

export const getSalesQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema.extend({
    pos_register_id: positiveIdSchema.optional(),
    pos_session_id: positiveIdSchema.optional(),
    stock_location_id: positiveIdSchema.optional(),
    customer_id: positiveIdSchema.optional(),
    sale_type: z.enum(Object.values(SALE_TYPES)).optional(),
    status: z.enum(Object.values(SALE_STATUSES)).optional(),
    from_date: optionalTimestampSchema,
    to_date: optionalTimestampSchema,
  })
);
