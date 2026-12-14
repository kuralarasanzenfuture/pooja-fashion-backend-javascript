import { z } from 'zod';
import {
  idParamSchema,
  positiveIdSchema,
  registerIdParamSchema,
  nonNegativeMoneySchema,
  optionalTimestampSchema,
  basePaginationQuerySchema,
  stripEmptyQueryValues,
} from '../shared/pos.validation.js';
import { POS_SESSION_STATUSES } from './posSession.types.js';

export const posSessionIdParamSchema = idParamSchema;
export const posSessionRegisterParamSchema = registerIdParamSchema;

export const openPosSessionSchema = z.object({
  company_id: positiveIdSchema.optional(),
  pos_register_id: positiveIdSchema,
  cashier_user_id: positiveIdSchema.optional(),
  session_number: z.string().trim().min(1).max(50).optional(),
  opened_at: optionalTimestampSchema,
  opening_cash: nonNegativeMoneySchema.optional().default(0),
  opening_notes: z.string().trim().max(2000).nullable().optional(),
});

export const closePosSessionSchema = z.object({
  actual_cash: nonNegativeMoneySchema,
  closed_at: optionalTimestampSchema,
  closing_notes: z.string().trim().max(2000).nullable().optional(),
});

export const cancelPosSessionSchema = z.object({
  closing_notes: z.string().trim().max(2000).nullable().optional(),
});

export const getPosSessionsQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema.extend({
    pos_register_id: positiveIdSchema.optional(),
    cashier_user_id: positiveIdSchema.optional(),
    status: z.enum(Object.values(POS_SESSION_STATUSES)).optional(),
  })
);
