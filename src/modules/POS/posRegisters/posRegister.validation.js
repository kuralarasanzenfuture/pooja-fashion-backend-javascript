import { z } from 'zod';
import {
  idParamSchema,
  positiveIdSchema,
  basePaginationQuerySchema,
  stripEmptyQueryValues,
} from '../shared/pos.validation.js';

export const posRegisterIdParamSchema = idParamSchema;

export const createPosRegisterSchema = z.object({
  company_id: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  stock_location_id: positiveIdSchema.optional(),
  register_code: z.string().trim().min(1).max(50).optional(),
  register_name: z.string().trim().min(1, 'Register name is required').max(150),
  is_active: z.boolean().optional().default(true),
  is_default: z.boolean().optional().default(false),
});

export const updatePosRegisterSchema = z
  .object({
    stock_location_id: positiveIdSchema.optional(),
    register_code: z.string().trim().min(1).max(50).optional(),
    register_name: z.string().trim().min(1).max(150).optional(),
    is_active: z.boolean().optional(),
    is_default: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const updatePosRegisterStatusSchema = z.object({
  is_active: z.boolean({ required_error: 'is_active is required' }),
});

export const getPosRegistersQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema.extend({
    stock_location_id: positiveIdSchema.optional(),
    is_active: z.enum(['true', 'false']).optional(),
    is_default: z.enum(['true', 'false']).optional(),
  })
);
