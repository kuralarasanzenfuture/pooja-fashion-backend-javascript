import { z } from 'zod';
import {
  SUPPLIER_BANK_ACCOUNT_TYPES,
  SUPPLIER_BANK_SORT_FIELDS,
} from './supplierBankAccount.types.js';
import {
  positiveIdSchema,
  nullableTrimmedString,
  optionalIfscSchema,
  toBool,
  toOptionalBool,
} from '../shared/supplierManagement.validation.js';

export const supplierBankAccountIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const createSupplierBankAccountSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  supplier_id: positiveIdSchema,
  bank_name: z.string().trim().min(1, 'bank_name is required').max(150),
  branch_name: nullableTrimmedString(150),
  account_holder_name: z.string().trim().min(1, 'account_holder_name is required').max(150),
  account_number: z.string().trim().min(1, 'account_number is required').max(50),
  account_type: z
    .enum(Object.values(SUPPLIER_BANK_ACCOUNT_TYPES))
    .default(SUPPLIER_BANK_ACCOUNT_TYPES.CURRENT),
  ifsc_code: optionalIfscSchema,
  upi_id: nullableTrimmedString(150),
  is_primary: z.preprocess(toBool, z.boolean()).default(false),
  is_active: z.preprocess(toBool, z.boolean()).default(true),
});

export const updateSupplierBankAccountSchema = z
  .object({
    bank_name: z.string().trim().min(1).max(150).optional(),
    branch_name: nullableTrimmedString(150),
    account_holder_name: z.string().trim().min(1).max(150).optional(),
    account_number: z.string().trim().min(1).max(50).optional(),
    account_type: z.enum(Object.values(SUPPLIER_BANK_ACCOUNT_TYPES)).optional(),
    ifsc_code: optionalIfscSchema,
    upi_id: nullableTrimmedString(150),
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

export const updateSupplierBankAccountStatusSchema = z.object({
  is_active: z.preprocess(toBool, z.boolean({ required_error: 'is_active is required' })),
});

const sortFieldEnum = z.enum(Object.values(SUPPLIER_BANK_SORT_FIELDS));

export const getSupplierBankAccountsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  supplier_id: positiveIdSchema.optional(),
  account_type: z.enum(Object.values(SUPPLIER_BANK_ACCOUNT_TYPES)).optional(),
  is_active: z.preprocess(toOptionalBool, z.boolean().optional()).optional(),
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(SUPPLIER_BANK_SORT_FIELDS.ID),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

