import { z } from 'zod';
import {
  idParamSchema,
  departmentIdParamSchema,
  positiveIdSchema,
  optionalPositiveIdSchema,
  basePaginationQuerySchema,
  stripEmptyQueryValues,
} from '../shared/employeeManagement.validation.js';

export const designationIdParamSchema = idParamSchema;
export const designationDeptParamSchema = departmentIdParamSchema;

export const createDesignationSchema = z.object({
  company_id: positiveIdSchema.optional(),
  department_id: optionalPositiveIdSchema,
  designation_code: z.string().trim().min(1).max(30).optional(),
  designation_name: z.string().trim().min(1, 'Designation name is required').max(100),
  description: z.string().trim().max(1000).nullable().optional(),
  is_active: z.boolean().optional().default(true),
});

export const seedDefaultDesignationsSchema = z.object({
  company_id: positiveIdSchema.optional(),
});

export const updateDesignationSchema = z
  .object({
    department_id: optionalPositiveIdSchema,
    designation_code: z.string().trim().min(1).max(30).optional(),
    designation_name: z.string().trim().min(1).max(100).optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    is_active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const updateDesignationStatusSchema = z.object({
  is_active: z.boolean({ required_error: 'is_active is required' }),
});

export const getDesignationsQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema.extend({
    department_id: positiveIdSchema.optional(),
  })
);
