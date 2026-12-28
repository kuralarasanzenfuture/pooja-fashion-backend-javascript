import { z } from 'zod';
import { MODULE_ACTION_SORT_FIELDS } from './moduleAction.types.js';
import {
  positiveIdSchema,
  nullableTrimmedString,
  requiredUpperCodeSchema,
  optionalUpperCodeSchema,
  toBool,
  stripEmptyQueryValues,
  basePaginationQuerySchema,
} from '../shared/permission.validation.js';

export const actionIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const createModuleActionSchema = z.object({
  module_id: positiveIdSchema,
  action_code: requiredUpperCodeSchema('Action code', 50),
  action_name: z
    .string({ required_error: 'Action name is required' })
    .trim()
    .min(1, 'Action name is required')
    .max(100, 'Action name must be at most 100 characters'),
  description: nullableTrimmedString(255),
  is_active: z.preprocess(toBool, z.boolean()).optional().default(true),
});

export const bulkCreateModuleActionsSchema = z.object({
  module_id: positiveIdSchema,
  actions: z
    .array(
      z.union([
        requiredUpperCodeSchema('Action code', 50),
        z.object({
          action_code: requiredUpperCodeSchema('Action code', 50),
          action_name: z.string().trim().min(1).max(100).optional(),
          description: nullableTrimmedString(255),
          is_active: z.preprocess(toBool, z.boolean()).optional().default(true),
        }),
      ])
    )
    .min(1, 'At least one action is required')
    .max(30, 'Maximum 30 actions per batch'),
});

export const updateModuleActionSchema = z
  .object({
    module_id: positiveIdSchema.optional(),
    action_code: optionalUpperCodeSchema('Action code', 50),
    action_name: z
      .string()
      .trim()
      .min(1, 'Action name cannot be empty')
      .max(100, 'Action name must be at most 100 characters')
      .optional(),
    description: nullableTrimmedString(255),
    is_active: z.preprocess(toBool, z.boolean()).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const updateModuleActionStatusSchema = z.object({
  is_active: z.preprocess(toBool, z.boolean()).optional(),
});

export const getModuleActionsQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema.extend({
    module_id: positiveIdSchema.optional(),
    module_code: z.string().trim().max(100).optional(),
    action_code: z.string().trim().max(50).optional(),
    sortBy: z.enum(Object.values(MODULE_ACTION_SORT_FIELDS)).optional(),
    sort_by: z.enum(Object.values(MODULE_ACTION_SORT_FIELDS)).optional(),
  })
);
