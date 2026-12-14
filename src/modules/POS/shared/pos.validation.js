import { z } from 'zod';

export const positiveIdSchema = z.coerce
  .number({
    required_error: 'ID is required',
    invalid_type_error: 'ID must be a valid number',
  })
  .int('ID must be an integer')
  .positive('ID must be a positive integer');

export const optionalPositiveIdSchema = positiveIdSchema.nullable().optional();

export const idParamSchema = z.object({
  id: positiveIdSchema,
});

export const branchIdParamSchema = z.object({
  branchId: positiveIdSchema,
});

export const registerIdParamSchema = z.object({
  registerId: positiveIdSchema,
});

export const sessionIdParamSchema = z.object({
  sessionId: positiveIdSchema,
});

export const saleIdParamSchema = z.object({
  saleId: positiveIdSchema,
});

export const nonNegativeMoneySchema = z.coerce
  .number({ invalid_type_error: 'Amount must be a number' })
  .min(0, 'Amount cannot be negative')
  .finite('Amount must be finite');

export const positiveMoneySchema = z.coerce
  .number({
    required_error: 'Amount is required',
    invalid_type_error: 'Amount must be a number',
  })
  .positive('Amount must be greater than 0')
  .finite('Amount must be finite');

export const optionalSignedMoneySchema = z.coerce
  .number({ invalid_type_error: 'Amount must be a number' })
  .finite('Amount must be finite')
  .optional()
  .default(0);

export const nonNegativeRateSchema = z.coerce
  .number({ invalid_type_error: 'Rate must be a number' })
  .min(0, 'Rate cannot be negative')
  .max(100, 'Rate cannot exceed 100%')
  .finite('Rate must be finite');

export const positiveQtySchema = z.coerce
  .number({
    required_error: 'Quantity is required',
    invalid_type_error: 'Quantity must be a number',
  })
  .positive('Quantity must be greater than 0')
  .finite('Quantity must be finite');

export const optionalDateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be formatted as YYYY-MM-DD')
  .nullable()
  .optional();

export const optionalTimestampSchema = z
  .string()
  .trim()
  .refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid ISO timestamp')
  .nullable()
  .optional();

export const stripEmptyQueryValues = (obj = {}) => {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== '' && v !== undefined) {
      out[k] = v;
    }
  }
  return out;
};

export const basePaginationQuerySchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  branchId: positiveIdSchema.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z.string().trim().optional(),
  sort_by: z.string().trim().optional(),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
  search: z.string().trim().max(150).optional(),
});
