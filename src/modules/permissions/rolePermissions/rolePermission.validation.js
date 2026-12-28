import { z } from 'zod';
import {
  positiveIdSchema,
  roleIdParamSchema,
  roleActionParamSchema,
  requiredBoolSchema,
  stripEmptyQueryValues,
} from '../shared/permission.validation.js';
import { ROLE_PERMISSION_PRESETS } from '../shared/permission.catalog.js';

export { roleIdParamSchema, roleActionParamSchema };

export const bulkRolePermissionSchema = z.object({
  role_id: positiveIdSchema,
  permissions: z
    .array(
      z.object({
        action_id: positiveIdSchema,
        is_allowed: requiredBoolSchema,
      })
    )
    .min(1, 'At least one permission entry is required')
    .superRefine((items, ctx) => {
      const seen = new Set();
      items.forEach((item, index) => {
        if (seen.has(item.action_id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [index, 'action_id'],
            message: `Duplicate action_id ${item.action_id} found`,
          });
        }
        seen.add(item.action_id);
      });
    }),
});

export const setSingleRolePermissionSchema = z.object({
  is_allowed: requiredBoolSchema,
});

export const copyRolePermissionsSchema = z
  .object({
    source_role_id: positiveIdSchema,
    target_role_id: positiveIdSchema,
    overwrite: z.boolean().optional().default(true),
  })
  .refine((d) => d.source_role_id !== d.target_role_id, {
    message: 'source_role_id and target_role_id must be different',
    path: ['target_role_id'],
  });

export const applyRolePresetSchema = z.object({
  preset_code: z
    .string()
    .trim()
    .toUpperCase()
    .refine((val) => Object.keys(ROLE_PERMISSION_PRESETS).includes(val), {
      message: `preset_code must be one of: ${Object.keys(ROLE_PERMISSION_PRESETS).join(', ')}`,
    })
    .optional(),
});

export const rolePermissionsQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  z.object({
    company_id: positiveIdSchema.optional(),
    companyId: positiveIdSchema.optional(),
    include_inactive: z.enum(['true', 'false']).optional(),
  })
);
