import { z } from 'zod';
import {
  SHIFT_ASSIGNMENT_STATUSES,
  SHIFT_ASSIGNMENT_SORT_FIELDS,
} from './employeeShiftAssignment.types.js';
import {
  positiveIdSchema,
  optionalDateOnlySchema,
  requiredDateOnlySchema,
  stripEmptyQueryValues,
  toBool,
  basePaginationQuerySchema,
} from '../shared/employeeManagement.validation.js';

export const shiftAssignmentIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const createShiftAssignmentSchema = z
  .object({
    company_id: positiveIdSchema.optional(),
    companyId: positiveIdSchema.optional(),
    employee_id: positiveIdSchema,
    branch_id: positiveIdSchema,
    shift_id: positiveIdSchema,
    effective_from: requiredDateOnlySchema,
    effective_to: optionalDateOnlySchema,
    assignment_status: z.enum(SHIFT_ASSIGNMENT_STATUSES).default('active'),
    close_previous: z.preprocess(toBool, z.boolean()).default(false),
  })
  .refine((data) => !data.effective_to || data.effective_to >= data.effective_from, {
    message: 'effective_to must be on or after effective_from',
    path: ['effective_to'],
  });

export const updateShiftAssignmentSchema = z
  .object({
    branch_id: positiveIdSchema.optional(),
    shift_id: positiveIdSchema.optional(),
    effective_from: optionalDateOnlySchema,
    effective_to: optionalDateOnlySchema,
    assignment_status: z.enum(SHIFT_ASSIGNMENT_STATUSES).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const updateShiftAssignmentStatusSchema = z.object({
  assignment_status: z.enum(SHIFT_ASSIGNMENT_STATUSES, {
    required_error: 'assignment_status is required',
  }),
  effective_to: optionalDateOnlySchema,
});

export const getShiftAssignmentsQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema.extend({
    employee_id: positiveIdSchema.optional(),
    branch_id: positiveIdSchema.optional(),
    shift_id: positiveIdSchema.optional(),
    assignment_status: z.enum(SHIFT_ASSIGNMENT_STATUSES).optional(),
    sort_by: z
      .enum(Object.values(SHIFT_ASSIGNMENT_SORT_FIELDS))
      .default(SHIFT_ASSIGNMENT_SORT_FIELDS.ID),
    sortBy: z.enum(Object.values(SHIFT_ASSIGNMENT_SORT_FIELDS)).optional(),
  })
);
