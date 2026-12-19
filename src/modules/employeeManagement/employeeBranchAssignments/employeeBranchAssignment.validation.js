import { z } from 'zod';
import {
  ASSIGNMENT_STATUSES,
  BRANCH_ASSIGNMENT_SORT_FIELDS,
} from './employeeBranchAssignment.types.js';
import {
  positiveIdSchema,
  optionalDateOnlySchema,
  requiredDateOnlySchema,
  stripEmptyQueryValues,
  toBool,
  basePaginationQuerySchema,
} from '../shared/employeeManagement.validation.js';

export const branchAssignmentIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const createBranchAssignmentSchema = z
  .object({
    company_id: positiveIdSchema.optional(),
    companyId: positiveIdSchema.optional(),
    employee_id: positiveIdSchema,
    branch_id: positiveIdSchema,
    is_primary: z.preprocess(toBool, z.boolean()).default(false),
    effective_from: requiredDateOnlySchema,
    effective_to: optionalDateOnlySchema,
    assignment_status: z.enum(ASSIGNMENT_STATUSES).default('active'),
  })
  .refine((data) => !data.effective_to || data.effective_to >= data.effective_from, {
    message: 'effective_to must be on or after effective_from',
    path: ['effective_to'],
  });

export const updateBranchAssignmentSchema = z
  .object({
    branch_id: positiveIdSchema.optional(),
    is_primary: z.preprocess((v) => (v === undefined ? undefined : toBool(v)), z.boolean().optional()),
    effective_from: optionalDateOnlySchema,
    effective_to: optionalDateOnlySchema,
    assignment_status: z.enum(ASSIGNMENT_STATUSES).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const updateBranchAssignmentStatusSchema = z.object({
  assignment_status: z.enum(ASSIGNMENT_STATUSES, {
    required_error: 'assignment_status is required',
  }),
  effective_to: optionalDateOnlySchema,
});

export const getBranchAssignmentsQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema.extend({
    employee_id: positiveIdSchema.optional(),
    branch_id: positiveIdSchema.optional(),
    assignment_status: z.enum(ASSIGNMENT_STATUSES).optional(),
    is_primary: z.enum(['true', 'false']).optional(),
    sort_by: z
      .enum(Object.values(BRANCH_ASSIGNMENT_SORT_FIELDS))
      .default(BRANCH_ASSIGNMENT_SORT_FIELDS.ID),
    sortBy: z.enum(Object.values(BRANCH_ASSIGNMENT_SORT_FIELDS)).optional(),
  })
);
