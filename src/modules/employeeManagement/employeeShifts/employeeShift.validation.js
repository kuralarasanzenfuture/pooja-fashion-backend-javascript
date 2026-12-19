import { z } from 'zod';
import { SHIFT_SORT_FIELDS } from './employeeShift.types.js';
import {
  positiveIdSchema,
  nullableTrimmedString,
  requiredTimeSchema,
  optionalTimeSchema,
  stripEmptyQueryValues,
  toBool,
  basePaginationQuerySchema,
} from '../shared/employeeManagement.validation.js';

export const employeeShiftIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const createShiftSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  shift_code: z.string().trim().min(1).max(30).optional(),
  shift_name: z.string().trim().min(1, 'shift_name is required').max(100),
  start_time: requiredTimeSchema,
  end_time: requiredTimeSchema,
  break_minutes: z.coerce.number().int().min(0, 'break_minutes cannot be negative').default(0),
  grace_minutes: z.coerce.number().int().min(0, 'grace_minutes cannot be negative').default(0),
  description: nullableTrimmedString(1000),
  is_active: z.preprocess(toBool, z.boolean()).default(true),
});

export const updateShiftSchema = z
  .object({
    shift_code: z.string().trim().min(1).max(30).optional(),
    shift_name: z.string().trim().min(1).max(100).optional(),
    start_time: optionalTimeSchema,
    end_time: optionalTimeSchema,
    break_minutes: z.coerce.number().int().min(0).optional(),
    grace_minutes: z.coerce.number().int().min(0).optional(),
    description: nullableTrimmedString(1000),
    is_active: z.preprocess((v) => (v === undefined ? undefined : toBool(v)), z.boolean().optional()),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const updateShiftStatusSchema = z.object({
  is_active: z.preprocess(toBool, z.boolean({ required_error: 'is_active is required' })),
});

export const seedDefaultShiftsSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
});

export const getShiftsQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema.extend({
    sort_by: z.enum(Object.values(SHIFT_SORT_FIELDS)).default(SHIFT_SORT_FIELDS.ID),
    sortBy: z.enum(Object.values(SHIFT_SORT_FIELDS)).optional(),
  })
);
