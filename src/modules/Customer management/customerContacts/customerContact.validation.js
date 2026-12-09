import { z } from 'zod';
import { CUSTOMER_CONTACT_SORT_FIELDS } from './customerContact.types.js';
import {
  positiveIdSchema,
  nullableTrimmedString,
  toBool,
  toOptionalBool,
} from '../shared/customerManagement.validation.js';

export const customerContactIdParamSchema = z.object({
  id: positiveIdSchema,
});

const optionalEmailSchema = z
  .string()
  .trim()
  .max(150)
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return val.toLowerCase();
  })
  .refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
    message: 'Invalid email format',
  });

export const createCustomerContactSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  customer_id: positiveIdSchema,
  contact_name: z.string().trim().min(1, 'contact_name is required').max(150),
  designation: nullableTrimmedString(100),
  phone: nullableTrimmedString(20),
  alternate_phone: nullableTrimmedString(20),
  email: optionalEmailSchema,
  is_primary: z.preprocess(toBool, z.boolean()).default(false),
  is_active: z.preprocess(toBool, z.boolean()).default(true),
});

export const updateCustomerContactSchema = z
  .object({
    contact_name: z.string().trim().min(1).max(150).optional(),
    designation: nullableTrimmedString(100),
    phone: nullableTrimmedString(20),
    alternate_phone: nullableTrimmedString(20),
    email: optionalEmailSchema,
    is_primary: z.preprocess(
      (v) => (v === undefined ? undefined : toBool(v)),
      z.boolean().optional()
    ),
    is_active: z.preprocess(
      (v) => (v === undefined ? undefined : toBool(v)),
      z.boolean().optional()
    ),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const updateCustomerContactStatusSchema = z.object({
  is_active: z.preprocess(toBool, z.boolean({ required_error: 'is_active is required' })),
});

const sortFieldEnum = z.enum(Object.values(CUSTOMER_CONTACT_SORT_FIELDS));

export const getCustomerContactsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  customer_id: positiveIdSchema.optional(),
  is_active: z.preprocess(toOptionalBool, z.boolean().optional()).optional(),
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(CUSTOMER_CONTACT_SORT_FIELDS.ID),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

