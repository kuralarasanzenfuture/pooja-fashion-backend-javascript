import { z } from 'zod';

const emptyToUndefined = (val) => (val === '' || val === null ? undefined : val);

export const getSessionsQuerySchema = z.object({
  page: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).default(1)),
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(100).default(20)),
  company_id: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().optional()),
  user_id: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().optional()),
  status: z.preprocess(
    emptyToUndefined,
    z.enum(['all', 'active', 'expired', 'revoked']).default('all')
  ),
  device_type: z.preprocess(emptyToUndefined, z.string().trim().max(50).optional()),
  search: z.preprocess(emptyToUndefined, z.string().trim().max(150).optional()),
  sortBy: z.preprocess(
    emptyToUndefined,
    z.enum(['last_activity_at', 'created_at', 'expires_at', 'username']).default('last_activity_at')
  ),
  sortOrder: z.preprocess(
    emptyToUndefined,
    z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc')
  ),
});

export const sessionIdParamSchema = z.object({
  sessionId: z.string().uuid('Invalid session ID format. Must be a valid UUID'),
});

export const getLoginHistoryQuerySchema = z.object({
  page: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).default(1)),
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(100).default(20)),
  company_id: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().optional()),
  user_id: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().optional()),
  status: z.preprocess(
    emptyToUndefined,
    z.enum(['success', 'failed', 'blocked', 'locked', 'logout']).optional()
  ),
  start_date: z.preprocess(emptyToUndefined, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()),
  end_date: z.preprocess(emptyToUndefined, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()),
  search: z.preprocess(emptyToUndefined, z.string().trim().max(150).optional()),
  sortOrder: z.preprocess(
    emptyToUndefined,
    z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc')
  ),
});

export const getPasswordHistoryQuerySchema = z.object({
  page: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).default(1)),
  limit: z.preprocess(emptyToUndefined, z.coerce.number().int().min(1).max(100).default(20)),
  company_id: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().optional()),
  user_id: z.preprocess(emptyToUndefined, z.coerce.number().int().positive().optional()),
  must_change_password: z.preprocess(
    (val) => {
      if (val === '' || val === null || val === undefined) return undefined;
      if (val === true || val === 'true') return true;
      if (val === false || val === 'false') return false;
      return val;
    },
    z.boolean().optional()
  ),
  start_date: z.preprocess(emptyToUndefined, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()),
  end_date: z.preprocess(emptyToUndefined, z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()),
  search: z.preprocess(emptyToUndefined, z.string().trim().max(150).optional()),
  sortOrder: z.preprocess(
    emptyToUndefined,
    z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc')
  ),
});

export const forcePasswordChangeSchema = z.object({
  must_change_password: z.boolean(),
});

export default {
  getSessionsQuerySchema,
  sessionIdParamSchema,
  getLoginHistoryQuerySchema,
  getPasswordHistoryQuerySchema,
  forcePasswordChangeSchema,
};
