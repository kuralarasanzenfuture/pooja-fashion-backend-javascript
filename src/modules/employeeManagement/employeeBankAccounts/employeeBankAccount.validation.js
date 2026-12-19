import { z } from 'zod';
import {
  EMPLOYEE_BANK_ACCOUNT_TYPES,
  EMPLOYEE_BANK_SORT_FIELDS,
} from './employeeBankAccount.types.js';
import {
  positiveIdSchema,
  nullableTrimmedString,
  optionalIfscSchema,
  stripEmptyQueryValues,
  toBool,
  basePaginationQuerySchema,
} from '../shared/employeeManagement.validation.js';

export const employeeBankAccountIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const createEmployeeBankAccountSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  employee_id: positiveIdSchema,
  bank_name: z.string().trim().min(1, 'bank_name is required').max(150),
  branch_name: nullableTrimmedString(150),
  account_holder_name: z.string().trim().min(1, 'account_holder_name is required').max(150),
  account_number: z.string().trim().min(4, 'account_number must be at least 4 characters').max(50),
  account_type: z.enum(EMPLOYEE_BANK_ACCOUNT_TYPES).default('salary'),
  ifsc_code: optionalIfscSchema,
  is_primary: z.preprocess(toBool, z.boolean()).default(false),
  is_active: z.preprocess(toBool, z.boolean()).default(true),
});

export const updateEmployeeBankAccountSchema = z
  .object({
    bank_name: z.string().trim().min(1).max(150).optional(),
    branch_name: nullableTrimmedString(150),
    account_holder_name: z.string().trim().min(1).max(150).optional(),
    account_number: z.string().trim().min(4).max(50).optional(),
    account_type: z.enum(EMPLOYEE_BANK_ACCOUNT_TYPES).optional(),
    ifsc_code: optionalIfscSchema,
    is_primary: z.preprocess((v) => (v === undefined ? undefined : toBool(v)), z.boolean().optional()),
    is_active: z.preprocess((v) => (v === undefined ? undefined : toBool(v)), z.boolean().optional()),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const updateEmployeeBankAccountStatusSchema = z.object({
  is_active: z.preprocess(toBool, z.boolean({ required_error: 'is_active is required' })),
});

export const getEmployeeBankAccountsQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema.extend({
    employee_id: positiveIdSchema.optional(),
    account_type: z.enum(EMPLOYEE_BANK_ACCOUNT_TYPES).optional(),
    is_primary: z.enum(['true', 'false']).optional(),
    reveal: z.enum(['true', 'false']).optional(),
    sort_by: z
      .enum(Object.values(EMPLOYEE_BANK_SORT_FIELDS))
      .default(EMPLOYEE_BANK_SORT_FIELDS.ID),
    sortBy: z.enum(Object.values(EMPLOYEE_BANK_SORT_FIELDS)).optional(),
  })
);
