import { z } from 'zod';
import {
  idParamSchema,
  positiveIdSchema,
  basePaginationQuerySchema,
  stripEmptyQueryValues,
} from '../shared/pos.validation.js';
import { PAYMENT_METHOD_TYPES } from './paymentMethod.types.js';

export const paymentMethodIdParamSchema = idParamSchema;

export const createPaymentMethodSchema = z.object({
  company_id: positiveIdSchema.optional(),
  method_code: z.string().trim().min(1).max(40).optional(),
  method_name: z.string().trim().min(1, 'Payment method name is required').max(100),
  method_type: z.enum(Object.values(PAYMENT_METHOD_TYPES)),
  requires_reference: z.boolean().optional().default(false),
  is_active: z.boolean().optional().default(true),
  display_order: z.coerce.number().int().min(0).optional().default(0),
});

export const seedDefaultPaymentMethodsSchema = z.object({
  company_id: positiveIdSchema.optional(),
});

export const updatePaymentMethodSchema = z
  .object({
    method_code: z.string().trim().min(1).max(40).optional(),
    method_name: z.string().trim().min(1).max(100).optional(),
    method_type: z.enum(Object.values(PAYMENT_METHOD_TYPES)).optional(),
    requires_reference: z.boolean().optional(),
    is_active: z.boolean().optional(),
    display_order: z.coerce.number().int().min(0).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const updatePaymentMethodStatusSchema = z.object({
  is_active: z.boolean({ required_error: 'is_active is required' }),
});

export const getPaymentMethodsQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema.extend({
    method_type: z.enum(Object.values(PAYMENT_METHOD_TYPES)).optional(),
    is_active: z.enum(['true', 'false']).optional(),
  })
);
