import { z } from 'zod';
import {
  positiveIdSchema,
  userIdParamSchema,
  userActionParamSchema,
  nullableBoolSchema,
  stripEmptyQueryValues,
} from '../shared/permission.validation.js';

export { userIdParamSchema, userActionParamSchema };

export const bulkUserPermissionSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  user_id: positiveIdSchema,
  permissions: z
    .array(
      z.object({
        action_id: positiveIdSchema,
        is_allowed: nullableBoolSchema,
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

export const setSingleUserPermissionSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  is_allowed: nullableBoolSchema,
});

export const userPermissionsQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  z.object({
    company_id: positiveIdSchema.optional(),
    companyId: positiveIdSchema.optional(),
    include_inactive: z.enum(['true', 'false']).optional(),
  })
);
