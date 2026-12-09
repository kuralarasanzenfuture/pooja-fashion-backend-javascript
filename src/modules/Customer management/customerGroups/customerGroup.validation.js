import { z } from 'zod';
import { CUSTOMER_GROUP_SORT_FIELDS } from './customerGroup.types.js';
import {
  positiveIdSchema,
  nullableTrimmedString,
  toBool,
  toOptionalBool,
} from '../shared/customerManagement.validation.js';

export const customerGroupIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const createCustomerGroupSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  group_code: z
    .string()
    .trim()
    .min(1, 'Group code cannot be empty')
    .max(50, 'Group code cannot exceed 50 characters')
    .regex(/^[A-Za-z0-9_-]+$/, 'Group code may contain letters, numbers, hyphens, and underscores only')
    .transform((v) => v.toUpperCase())
    .optional(),
  group_name: z
    .string()
    .trim()
    .min(1, 'Group name is required')
    .max(100, 'Group name cannot exceed 100 characters'),
  description: nullableTrimmedString(2000),
  default_credit_limit: z.coerce
    .number()
    .min(0, 'Default credit limit cannot be negative')
    .default(0),
  default_credit_days: z.coerce
    .number()
    .int('Default credit days must be an integer')
    .min(0, 'Default credit days cannot be negative')
    .default(0),
  is_active: z.preprocess(toBool, z.boolean()).default(true),
});

export const updateCustomerGroupSchema = z
  .object({
    group_code: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .regex(/^[A-Za-z0-9_-]+$/, 'Group code may contain letters, numbers, hyphens, and underscores only')
      .transform((v) => v.toUpperCase())
      .optional(),
    group_name: z.string().trim().min(1).max(100).optional(),
    description: nullableTrimmedString(2000),
    default_credit_limit: z.coerce.number().min(0).optional(),
    default_credit_days: z.coerce.number().int().min(0).optional(),
    is_active: z.preprocess(
      (v) => (v === undefined ? undefined : toBool(v)),
      z.boolean().optional()
    ),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const updateCustomerGroupStatusSchema = z.object({
  is_active: z.preprocess(toBool, z.boolean({ required_error: 'is_active is required' })),
});

const sortFieldEnum = z.enum(Object.values(CUSTOMER_GROUP_SORT_FIELDS));

export const getCustomerGroupsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  is_active: z.preprocess(toOptionalBool, z.boolean().optional()).optional(),
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(CUSTOMER_GROUP_SORT_FIELDS.GROUP_NAME),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('asc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

export const getAllCustomerGroupsQuerySchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  is_active: z.preprocess(toOptionalBool, z.boolean().optional()).optional(),
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(CUSTOMER_GROUP_SORT_FIELDS.GROUP_NAME),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('asc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

export const getCustomerGroupStatsQuerySchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
});

export const checkCustomerGroupCodeQuerySchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  group_code: z.string().trim().min(1, 'group_code is required').max(50),
  exclude_id: positiveIdSchema.optional(),
  excludeId: positiveIdSchema.optional(),
});

export const seedDefaultCustomerGroupsSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
});

