import { z } from 'zod';
import {
  positiveIdSchema,
  optionalDateOnlySchema,
  stripEmptyQueryValues,
  toOptionalBool,
} from '../../employeeManagement/shared/employeeManagement.validation.js';
import { DEFAULT_REPORT_TIMEZONE } from './reports.types.js';

const withDateRangeValidation = (schema) =>
  schema.refine((q) => !q.from_date || !q.to_date || q.to_date >= q.from_date, {
    message: 'to_date must be greater than or equal to from_date',
    path: ['to_date'],
  });

const baseShape = {
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  from_date: optionalDateOnlySchema,
  to_date: optionalDateOnlySchema,
  focus_date: optionalDateOnlySchema,
  search: z.string().trim().max(150).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
  timezone: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .refine((tz) => {
      try {
        Intl.DateTimeFormat(undefined, { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }, 'Invalid IANA timezone')
    .optional()
    .default(DEFAULT_REPORT_TIMEZONE),
};

export const baseReportQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  withDateRangeValidation(
    z.object({
      ...baseShape,
      category_id: positiveIdSchema.optional(),
      brand_id: positiveIdSchema.optional(),
      product_id: positiveIdSchema.optional(),
      supplier_id: positiveIdSchema.optional(),
      customer_id: positiveIdSchema.optional(),
      employee_id: positiveIdSchema.optional(),
      user_id: positiveIdSchema.optional(),
      payment_method_id: positiveIdSchema.optional(),
    })
  )
);

export const monthlyReportQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  withDateRangeValidation(
    z.object({
      ...baseShape,
      year: z.coerce.number().int().min(2000).max(2100).optional(),
    })
  )
);

export const purchaseReturnsReportQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  withDateRangeValidation(
    z.object({
      ...baseShape,
      supplier_id: positiveIdSchema.optional(),
      status: z.enum(['draft', 'posted', 'cancelled']).optional(),
      settlement_type: z.enum(['supplier_credit', 'refund', 'replacement']).optional(),
    })
  )
);

export const inventoryCurrentQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  z.object({
    ...baseShape,
    stock_location_id: positiveIdSchema.optional(),
    category_id: positiveIdSchema.optional(),
    brand_id: positiveIdSchema.optional(),
    product_id: positiveIdSchema.optional(),
    include_zero: z.preprocess(toOptionalBool, z.boolean()).optional(),
  })
);

export const inventoryMovementQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  withDateRangeValidation(
    z.object({
      ...baseShape,
      stock_location_id: positiveIdSchema.optional(),
      product_id: positiveIdSchema.optional(),
      variant_id: positiveIdSchema.optional(),
      movement_type: z
        .enum([
          'purchase_receipt',
          'purchase_return',
          'sale',
          'sale_return',
          'transfer_in',
          'transfer_out',
          'adjustment_in',
          'adjustment_out',
          'opening_stock',
        ])
        .optional(),
    })
  )
);

export const inventoryValuationQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  z.object({
    ...baseShape,
    stock_location_id: positiveIdSchema.optional(),
    category_id: positiveIdSchema.optional(),
    brand_id: positiveIdSchema.optional(),
    group_by: z.enum(['variant', 'product', 'category', 'location']).optional().default('product'),
  })
);

export const inventoryLowStockQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  z.object({
    ...baseShape,
    stock_location_id: positiveIdSchema.optional(),
    category_id: positiveIdSchema.optional(),
    brand_id: positiveIdSchema.optional(),
    threshold: z.coerce.number().min(0).max(100000).optional().default(10),
  })
);

export const inventoryVelocityQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  withDateRangeValidation(
    z.object({
      ...baseShape,
      days: z.coerce.number().int().min(1).max(730).optional().default(30),
      dead_days: z.coerce.number().int().min(1).max(730).optional().default(90),
      category_id: positiveIdSchema.optional(),
      brand_id: positiveIdSchema.optional(),
      slow_threshold: z.coerce.number().min(0).max(10000).optional().default(5),
      include_zero_sales: z.preprocess(toOptionalBool, z.boolean()).optional().default(true),
    })
  )
);

export const customerSupplierDueQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  withDateRangeValidation(
    z.object({
      ...baseShape,
      customer_group_id: positiveIdSchema.optional(),
      supplier_group_id: positiveIdSchema.optional(),
      include_zero: z.preprocess(toOptionalBool, z.boolean()).optional().default(false),
    })
  )
);

export const statementReportQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  withDateRangeValidation(
    z.object({
      ...baseShape,
      customer_id: positiveIdSchema.optional(),
      supplier_id: positiveIdSchema.optional(),
      transaction_type: z.string().trim().max(40).optional(),
    })
  )
);

export const financeCashBankQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  withDateRangeValidation(
    z.object({
      ...baseShape,
      bank_account_id: positiveIdSchema.optional(),
      payment_method: z.string().trim().max(40).optional(),
      pos_register_id: positiveIdSchema.optional(),
    })
  )
);

export const gstReportQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  withDateRangeValidation(
    z.object({
      ...baseShape,
      supply_type: z.enum(['all', 'B2B', 'B2C']).optional().default('all'),
      supplier_id: positiveIdSchema.optional(),
      customer_id: positiveIdSchema.optional(),
    })
  )
);
