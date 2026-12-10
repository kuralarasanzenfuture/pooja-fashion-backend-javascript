import { z } from 'zod';
import {
  SUPPLIER_TRANSACTION_TYPES,
  SUPPLIER_TRANSACTION_SORT_FIELDS,
} from './supplierTransaction.types.js';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  optionalDateStringSchema,
} from '../shared/supplierManagement.validation.js';

const txTypeEnum = z.enum(Object.values(SUPPLIER_TRANSACTION_TYPES));

export const supplierTransactionIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const createSupplierTransactionSchema = z
  .object({
    company_id: positiveIdSchema.optional(),
    companyId: positiveIdSchema.optional(),
    branch_id: optionalPositiveIdSchema.default(null),
    supplier_id: positiveIdSchema,
    transaction_no: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .regex(/^[A-Za-z0-9_-]+$/, 'transaction_no may contain letters, numbers, hyphens, and underscores only')
      .transform((v) => v.toUpperCase())
      .optional(),
    transaction_date: optionalDateStringSchema,
    transaction_type: txTypeEnum,
    reference_type: nullableTrimmedString(30),
    reference_id: optionalPositiveIdSchema.default(null),
    reference_no: nullableTrimmedString(100),
    debit_amount: z.coerce.number().min(0, 'debit_amount cannot be negative').default(0),
    credit_amount: z.coerce.number().min(0, 'credit_amount cannot be negative').default(0),
    description: nullableTrimmedString(2000),
  })
  .refine(
    (data) =>
      (data.debit_amount > 0 && data.credit_amount === 0) ||
      (data.credit_amount > 0 && data.debit_amount === 0),
    {
      message:
        'Exactly one of debit_amount or credit_amount must be greater than 0 while the other is 0',
      path: ['debit_amount'],
    }
  );

export const recordSupplierPaymentSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: optionalPositiveIdSchema.default(null),
  supplier_id: positiveIdSchema,
  amount: z.coerce.number().positive('Payment amount must be greater than 0'),
  transaction_no: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .regex(/^[A-Za-z0-9_-]+$/, 'transaction_no may contain letters, numbers, hyphens, and underscores only')
    .transform((v) => v.toUpperCase())
    .optional(),
  transaction_date: optionalDateStringSchema,
  reference_type: nullableTrimmedString(30),
  reference_id: optionalPositiveIdSchema.default(null),
  reference_no: nullableTrimmedString(100),
  description: nullableTrimmedString(2000),
});

export const reverseSupplierTransactionSchema = z.object({
  description: z
    .string()
    .trim()
    .min(1, 'Reversal description/reason is required')
    .max(500)
    .optional(),
  transaction_date: optionalDateStringSchema,
});

const sortFieldEnum = z.enum(Object.values(SUPPLIER_TRANSACTION_SORT_FIELDS));

export const getSupplierTransactionsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  supplier_id: positiveIdSchema.optional(),
  transaction_type: txTypeEnum.optional(),
  from_date: optionalDateStringSchema,
  to_date: optionalDateStringSchema,
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(SUPPLIER_TRANSACTION_SORT_FIELDS.TRANSACTION_DATE),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

export const getSupplierStatementQuerySchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  from_date: optionalDateStringSchema,
  to_date: optionalDateStringSchema,
  transaction_type: txTypeEnum.optional(),
});

export const getSupplierOutstandingQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  status: z.enum(['active', 'inactive', 'blocked']).optional(),
  only_payable: z
    .union([z.boolean(), z.enum(['true', 'false', 'TRUE', 'FALSE', '1', '0'])])
    .optional()
    .transform((v) => v === true || v === 'true' || v === 'TRUE' || v === '1'),
  search: z.string().trim().optional(),
});

