import { z } from 'zod';
import { MODULE_SORT_FIELDS } from './module.types.js';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  requiredUpperCodeSchema,
  optionalUpperCodeSchema,
  toBool,
  stripEmptyQueryValues,
  basePaginationQuerySchema,
} from '../shared/permission.validation.js';

export const moduleIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const createModuleSchema = z.object({
  name: z
    .string({ required_error: 'Module name is required' })
    .trim()
    .min(1, 'Module name is required')
    .max(100, 'Module name must be at most 100 characters'),
  code: requiredUpperCodeSchema('Module code', 100),
  description: nullableTrimmedString(1000),
  parent_id: optionalPositiveIdSchema,
  sort_order: z.coerce.number().int().min(0, 'Sort order must be >= 0').optional().default(0),
  is_active: z.preprocess(toBool, z.boolean()).optional().default(true),
});

export const updateModuleSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Module name cannot be empty')
      .max(100, 'Module name must be at most 100 characters')
      .optional(),
    code: optionalUpperCodeSchema('Module code', 100),
    description: nullableTrimmedString(1000),
    parent_id: optionalPositiveIdSchema,
    sort_order: z.coerce.number().int().min(0, 'Sort order must be >= 0').optional(),
    is_active: z.preprocess(toBool, z.boolean()).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const updateModuleStatusSchema = z.object({
  is_active: z.preprocess(toBool, z.boolean()).optional(),
});

export const checkModuleCodeQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  z.object({
    code: requiredUpperCodeSchema('Module code', 100),
    exclude_id: positiveIdSchema.optional(),
  })
);

export const getModulesQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema.extend({
    parent_id: positiveIdSchema.optional(),
    root_only: z.enum(['true', 'false']).optional(),
    include_actions: z.enum(['true', 'false']).optional(),
    sortBy: z.enum(Object.values(MODULE_SORT_FIELDS)).optional(),
    sort_by: z.enum(Object.values(MODULE_SORT_FIELDS)).optional(),
  })
);
