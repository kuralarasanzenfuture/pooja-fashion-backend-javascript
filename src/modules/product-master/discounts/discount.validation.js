import { z } from 'zod';
import { CAMPAIGN_STATUSES, DISCOUNT_SORT_FIELDS, DISCOUNT_TYPES } from './discount.types.js';

const idSchema = z
  .union([z.string().regex(/^\d+$/, 'Must be a numeric string'), z.number().int().positive()])
  .transform((val) => String(val));

const booleanPreprocess = (val) => {
  if (val === 'true' || val === true || val === 1 || val === '1') return true;
  if (val === 'false' || val === false || val === 0 || val === '0') return false;
  return val;
};

const optionalBooleanPreprocess = (val) => {
  if (val === 'true' || val === true || val === 1 || val === '1') return true;
  if (val === 'false' || val === false || val === 0 || val === '0') return false;
  return undefined;
};

const upperTrimPreprocess = (val) => {
  if (typeof val === 'string') return val.trim().toUpperCase();
  return val;
};

const requiredNonNegativeNumberSchema = z.preprocess(
  (val) => {
    if (val === undefined || val === null) return undefined;
    if (typeof val === 'string' && val.trim() === '') return undefined;
    return val;
  },
  z.coerce
    .number({
      required_error: 'Discount value is required',
      invalid_type_error: 'Discount value must be a valid number',
    })
    .finite('Discount value must be a finite number')
    .min(0, 'Discount value must be greater than or equal to 0')
);

const optionalNumberSchema = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    if (typeof val === 'string' && val.trim() === '') return null;
    return Number(val);
  },
  z
    .number({ invalid_type_error: 'Must be a valid number' })
    .finite('Must be a finite number')
    .nullable()
    .optional()
);

const datetimeSchema = z.preprocess(
  (val) => {
    if (val === undefined) return undefined;
    if (val === null) return null;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      return trimmed === '' ? null : trimmed;
    }
    if (val instanceof Date) {
      return Number.isNaN(val.getTime()) ? 'invalid-date' : val.toISOString();
    }
    return val;
  },
  z
    .string()
    .nullable()
    .optional()
    .refine(
      (val) => {
        if (!val) return true;
        return !Number.isNaN(Date.parse(val));
      },
      { message: 'Invalid datetime format' }
    )
);

export const discountIdParamSchema = z.object({
  id: idSchema,
});

export const companyIdParamSchema = z.object({
  companyId: idSchema,
});

export const discountCodeParamSchema = z.object({
  companyId: idSchema.optional(),
  discountCode: z.string().trim().min(1, 'Discount code is required').max(50),
});

export const createDiscountSchema = z
  .object({
    company_id: idSchema.optional(),
    discount_code: z
      .string()
      .trim()
      .min(1, 'Discount code must not be empty')
      .max(50, 'Discount code must not exceed 50 characters')
      .toUpperCase()
      .optional(),
    discount_name: z
      .string({ required_error: 'Discount name is required' })
      .trim()
      .min(1, 'Discount name is required')
      .max(150, 'Discount name must not exceed 150 characters'),
    discount_type: z.preprocess(
      upperTrimPreprocess,
      z.enum([DISCOUNT_TYPES.PERCENTAGE, DISCOUNT_TYPES.FIXED_AMOUNT], {
        errorMap: () => ({
          message: `Discount type must be one of: ${Object.values(DISCOUNT_TYPES).join(', ')}`,
        }),
      })
    ),
    discount_value: requiredNonNegativeNumberSchema,
    minimum_quantity: optionalNumberSchema
      .refine((val) => val === undefined || val === null || val > 0, {
        message: 'Minimum quantity must be greater than 0',
      })
      .default(null),
    maximum_discount: optionalNumberSchema
      .refine((val) => val === undefined || val === null || val >= 0, {
        message: 'Maximum discount must be greater than or equal to 0',
      })
      .default(null),
    start_at: datetimeSchema.default(null),
    end_at: datetimeSchema.default(null),
    priority: z.coerce.number().int('Priority must be an integer').default(0),
    is_stackable: z.preprocess(booleanPreprocess, z.boolean()).default(false),
    is_active: z.preprocess(booleanPreprocess, z.boolean()).default(true),
    created_by: z.coerce.number().int().positive().nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.discount_type === DISCOUNT_TYPES.PERCENTAGE && data.discount_value > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discount_value'],
        message: 'Percentage discount cannot exceed 100%',
      });
    }

    if (data.start_at && data.end_at) {
      const startTime = new Date(data.start_at).getTime();
      const endTime = new Date(data.end_at).getTime();
      if (endTime <= startTime) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['end_at'],
          message: 'end_at must be after start_at',
        });
      }
    }
  });

export const updateDiscountSchema = z
  .object({
    company_id: idSchema.optional(),
    discount_code: z
      .string()
      .trim()
      .min(1, 'Discount code must not be empty')
      .max(50, 'Discount code must not exceed 50 characters')
      .toUpperCase()
      .optional(),
    discount_name: z
      .string()
      .trim()
      .min(1, 'Discount name must not be empty')
      .max(150, 'Discount name must not exceed 150 characters')
      .optional(),
    discount_type: z
      .preprocess(
        upperTrimPreprocess,
        z.enum([DISCOUNT_TYPES.PERCENTAGE, DISCOUNT_TYPES.FIXED_AMOUNT], {
          errorMap: () => ({
            message: `Discount type must be one of: ${Object.values(DISCOUNT_TYPES).join(', ')}`,
          }),
        })
      )
      .optional(),
    discount_value: optionalNumberSchema.refine(
      (val) => val === undefined || (val !== null && val >= 0),
      {
        message: 'Discount value must be greater than or equal to 0',
      }
    ),
    minimum_quantity: optionalNumberSchema.refine(
      (val) => val === undefined || val === null || val > 0,
      {
        message: 'Minimum quantity must be greater than 0',
      }
    ),
    maximum_discount: optionalNumberSchema.refine(
      (val) => val === undefined || val === null || val >= 0,
      {
        message: 'Maximum discount must be greater than or equal to 0',
      }
    ),
    start_at: datetimeSchema,
    end_at: datetimeSchema,
    priority: z.coerce.number().int('Priority must be an integer').optional(),
    is_stackable: z.preprocess(booleanPreprocess, z.boolean()).optional(),
    is_active: z.preprocess(booleanPreprocess, z.boolean()).optional(),
    updated_by: z.coerce.number().int().positive().nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.discount_type === DISCOUNT_TYPES.PERCENTAGE &&
      data.discount_value !== undefined &&
      data.discount_value !== null &&
      data.discount_value > 100
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discount_value'],
        message: 'Percentage discount cannot exceed 100%',
      });
    }

    if (data.start_at && data.end_at) {
      const startTime = new Date(data.start_at).getTime();
      const endTime = new Date(data.end_at).getTime();
      if (endTime <= startTime) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['end_at'],
          message: 'end_at must be after start_at',
        });
      }
    }
  });

export const updateDiscountStatusSchema = z.object({
  is_active: z.preprocess(
    booleanPreprocess,
    z.boolean({ required_error: 'is_active is required' })
  ),
});

export const calculateDiscountSchema = z
  .object({
    amount: z.coerce.number().positive('Amount must be greater than 0'),
    quantity: z.coerce.number().positive('Quantity must be greater than 0').default(1),
    discount_id: idSchema.optional(),
    discount_ids: z.array(idSchema).min(1).optional(),
    discount_code: z.string().trim().min(1).max(50).toUpperCase().optional(),
    company_id: idSchema.optional(),
    discount_type: z
      .preprocess(
        upperTrimPreprocess,
        z.enum([DISCOUNT_TYPES.PERCENTAGE, DISCOUNT_TYPES.FIXED_AMOUNT])
      )
      .optional(),
    discount_value: optionalNumberSchema.refine(
      (val) => val === undefined || (val !== null && val >= 0),
      {
        message: 'Discount value must be greater than or equal to 0',
      }
    ),
    maximum_discount: optionalNumberSchema.refine(
      (val) => val === undefined || val === null || val >= 0,
      {
        message: 'Maximum discount must be greater than or equal to 0',
      }
    ),
    minimum_quantity: optionalNumberSchema.refine(
      (val) => val === undefined || val === null || val > 0,
      {
        message: 'Minimum quantity must be greater than 0',
      }
    ),
    as_of: datetimeSchema,
  })
  .superRefine((data, ctx) => {
    const hasId = Boolean(data.discount_id);
    const hasIds = Array.isArray(data.discount_ids) && data.discount_ids.length > 0;
    const hasCode = Boolean(data.discount_code);
    const hasDirect =
      data.discount_type !== undefined &&
      data.discount_value !== undefined &&
      data.discount_value !== null;

    if (!hasId && !hasIds && !hasCode && !hasDirect) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discount_id'],
        message:
          'Either discount_id or both discount_type and discount_value must be provided',
      });
    }

    if (
      data.discount_type === DISCOUNT_TYPES.PERCENTAGE &&
      data.discount_value !== undefined &&
      data.discount_value !== null &&
      data.discount_value > 100
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discount_value'],
        message: 'Percentage discount cannot exceed 100%',
      });
    }
  });

export const getDiscountsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sort_by: z
    .enum(Object.values(DISCOUNT_SORT_FIELDS))
    .default(DISCOUNT_SORT_FIELDS.PRIORITY),
  sortBy: z.enum(Object.values(DISCOUNT_SORT_FIELDS)).optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
  search: z.string().trim().optional(),
  company_id: idSchema.optional(),
  companyId: idSchema.optional(),
  discount_type: z
    .preprocess(
      upperTrimPreprocess,
      z.enum([DISCOUNT_TYPES.PERCENTAGE, DISCOUNT_TYPES.FIXED_AMOUNT])
    )
    .optional(),
  campaign_status: z
    .preprocess(
      upperTrimPreprocess,
      z.enum(Object.values(CAMPAIGN_STATUSES))
    )
    .optional(),
  is_active: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
  is_stackable: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
  currently_valid: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
  as_of: datetimeSchema,
});

export const getAllDiscountsQuerySchema = z.object({
  company_id: idSchema.optional(),
  companyId: idSchema.optional(),
  discount_type: z
    .preprocess(
      upperTrimPreprocess,
      z.enum([DISCOUNT_TYPES.PERCENTAGE, DISCOUNT_TYPES.FIXED_AMOUNT])
    )
    .optional(),
  is_active: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
  is_stackable: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
  currently_valid: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
  as_of: datetimeSchema,
  search: z.string().trim().optional(),
  sort_by: z.enum(Object.values(DISCOUNT_SORT_FIELDS)).default(DISCOUNT_SORT_FIELDS.PRIORITY),
  sortBy: z.enum(Object.values(DISCOUNT_SORT_FIELDS)).optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

export const getDiscountStatsQuerySchema = z.object({
  company_id: idSchema.optional(),
  companyId: idSchema.optional(),
});

export const checkDiscountNameQuerySchema = z
  .object({
    name: z.string().trim().min(1).optional(),
    discount_name: z.string().trim().min(1).optional(),
    company_id: idSchema.optional(),
    companyId: idSchema.optional(),
    exclude_id: idSchema.optional(),
    excludeId: idSchema.optional(),
  })
  .refine(
    (data) =>
      (data.name && data.name.length > 0) ||
      (data.discount_name && data.discount_name.length > 0),
    {
      message: 'Discount name is required',
      path: ['name'],
    }
  );

export const checkDiscountCodeQuerySchema = z
  .object({
    code: z.string().trim().min(1).optional(),
    discount_code: z.string().trim().min(1).optional(),
    company_id: idSchema.optional(),
    companyId: idSchema.optional(),
    exclude_id: idSchema.optional(),
    excludeId: idSchema.optional(),
  })
  .refine(
    (data) =>
      (data.code && data.code.length > 0) ||
      (data.discount_code && data.discount_code.length > 0),
    {
      message: 'Discount code is required',
      path: ['code'],
    }
  );

export const seedDefaultDiscountsSchema = z.object({
  company_id: idSchema.optional(),
  companyId: idSchema.optional(),
});

export default {
  discountIdParamSchema,
  companyIdParamSchema,
  discountCodeParamSchema,
  createDiscountSchema,
  updateDiscountSchema,
  updateDiscountStatusSchema,
  calculateDiscountSchema,
  getDiscountsQuerySchema,
  getAllDiscountsQuerySchema,
  getDiscountStatsQuerySchema,
  checkDiscountNameQuerySchema,
  checkDiscountCodeQuerySchema,
  seedDefaultDiscountsSchema,
};
