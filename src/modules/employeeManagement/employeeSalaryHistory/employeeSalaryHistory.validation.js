import { z } from 'zod';
import {
  SALARY_TYPES,
  SALARY_HISTORY_SORT_FIELDS,
} from './employeeSalaryHistory.types.js';
import {
  positiveIdSchema,
  nullableTrimmedString,
  optionalDateOnlySchema,
  requiredDateOnlySchema,
  stripEmptyQueryValues,
  toBool,
  basePaginationQuerySchema,
} from '../shared/employeeManagement.validation.js';

export const salaryHistoryIdParamSchema = z.object({
  id: positiveIdSchema,
});

const nonNegativeMoney = z.coerce
  .number({ invalid_type_error: 'Salary amount must be a valid number' })
  .min(0, 'Amount cannot be negative')
  .max(999999999.99);

export const createSalaryHistorySchema = z
  .object({
    company_id: positiveIdSchema.optional(),
    companyId: positiveIdSchema.optional(),
    employee_id: positiveIdSchema,
    salary_type: z.enum(SALARY_TYPES).default('monthly'),
    basic_salary: nonNegativeMoney.default(0),
    allowances: nonNegativeMoney.default(0),
    deductions: nonNegativeMoney.default(0),
    gross_salary: nonNegativeMoney.optional(),
    net_salary: nonNegativeMoney.optional(),
    effective_from: requiredDateOnlySchema,
    effective_to: optionalDateOnlySchema,
    revision_reason: nullableTrimmedString(1000),
    close_previous: z.preprocess(toBool, z.boolean()).default(true),
  })
  .refine((data) => !data.effective_to || data.effective_to >= data.effective_from, {
    message: 'effective_to must be on or after effective_from',
    path: ['effective_to'],
  });

export const updateSalaryHistorySchema = z
  .object({
    salary_type: z.enum(SALARY_TYPES).optional(),
    basic_salary: nonNegativeMoney.optional(),
    allowances: nonNegativeMoney.optional(),
    deductions: nonNegativeMoney.optional(),
    gross_salary: nonNegativeMoney.optional(),
    net_salary: nonNegativeMoney.optional(),
    effective_from: optionalDateOnlySchema,
    effective_to: optionalDateOnlySchema,
    revision_reason: nullableTrimmedString(1000),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const getSalaryHistoryQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema.extend({
    employee_id: positiveIdSchema.optional(),
    salary_type: z.enum(SALARY_TYPES).optional(),
    current_only: z.enum(['true', 'false']).optional(),
    from_date: optionalDateOnlySchema,
    to_date: optionalDateOnlySchema,
    sort_by: z
      .enum(Object.values(SALARY_HISTORY_SORT_FIELDS))
      .default(SALARY_HISTORY_SORT_FIELDS.EFFECTIVE_FROM),
    sortBy: z.enum(Object.values(SALARY_HISTORY_SORT_FIELDS)).optional(),
  })
);
