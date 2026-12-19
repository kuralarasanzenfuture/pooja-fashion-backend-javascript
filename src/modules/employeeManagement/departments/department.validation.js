import { z } from 'zod';
import {
  idParamSchema,
  positiveIdSchema,
  basePaginationQuerySchema,
  stripEmptyQueryValues,
} from '../shared/employeeManagement.validation.js';

export const departmentIdParamSchema = idParamSchema;

export const createDepartmentSchema = z.object({
  company_id: positiveIdSchema.optional(),
  department_code: z.string().trim().min(1).max(30).optional(),
  department_name: z.string().trim().min(1, 'Department name is required').max(100),
  description: z.string().trim().max(1000).nullable().optional(),
  is_active: z.boolean().optional().default(true),
});

export const seedDefaultDepartmentsSchema = z.object({
  company_id: positiveIdSchema.optional(),
});

export const updateDepartmentSchema = z
  .object({
    department_code: z.string().trim().min(1).max(30).optional(),
    department_name: z.string().trim().min(1).max(100).optional(),
    description: z.string().trim().max(1000).nullable().optional(),
    is_active: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const updateDepartmentStatusSchema = z.object({
  is_active: z.boolean({ required_error: 'is_active is required' }),
});

export const getDepartmentsQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema
);
