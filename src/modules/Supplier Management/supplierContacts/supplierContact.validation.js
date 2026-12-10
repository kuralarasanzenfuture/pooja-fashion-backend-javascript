import { z } from 'zod';
import { SUPPLIER_CONTACT_SORT_FIELDS } from './supplierContact.types.js';
import {
  positiveIdSchema,
  nullableTrimmedString,
  optionalEmailSchema,
  toBool,
  toOptionalBool,
} from '../shared/supplierManagement.validation.js';

export const supplierContactIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const createSupplierContactSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  supplier_id: positiveIdSchema,
  contact_name: z.string().trim().min(1, 'contact_name is required').max(150),
  designation: nullableTrimmedString(100),
  phone: nullableTrimmedString(20),
  alternate_phone: nullableTrimmedString(20),
  email: optionalEmailSchema,
  is_primary: z.preprocess(toBool, z.boolean()).default(false),
  is_active: z.preprocess(toBool, z.boolean()).default(true),
});

export const updateSupplierContactSchema = z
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

export const updateSupplierContactStatusSchema = z.object({
  is_active: z.preprocess(toBool, z.boolean({ required_error: 'is_active is required' })),
});

const sortFieldEnum = z.enum(Object.values(SUPPLIER_CONTACT_SORT_FIELDS));

export const getSupplierContactsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  supplier_id: positiveIdSchema.optional(),
  is_active: z.preprocess(toOptionalBool, z.boolean().optional()).optional(),
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(SUPPLIER_CONTACT_SORT_FIELDS.ID),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

