import { z } from 'zod';
import { PRODUCT_DISCOUNT_SORT_FIELDS } from './productDiscount.types.js';

const toBool = (val) => {
  if (val === 'true' || val === 'TRUE' || val === true || val === 1 || val === '1') return true;
  if (val === 'false' || val === 'FALSE' || val === false || val === 0 || val === '0') return false;
  return val;
};

const toOptionalBool = (val) => {
  if (val === undefined || val === null || val === '') return undefined;
  return toBool(val);
};

const idSchema = z
  .union([
    z.string().regex(/^[1-9]\d*$/, 'Must be a positive numeric ID string'),
    z.number().int().positive(),
  ])
  .transform((val) => String(val));

const optionalIdSchema = z
  .union([
    z.string().regex(/^[1-9]\d*$/, 'Must be a positive numeric ID string'),
    z.number().int().positive(),
  ])
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return String(val);
  });

const datetimeSchema = z
  .string()
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return val;
  })
  .refine(
    (val) => {
      if (!val) return true;
      return !isNaN(Date.parse(val));
    },
    { message: 'Invalid datetime format' }
  );

export const productDiscountIdParamSchema = z.object({
  id: idSchema,
});

export const productIdParamSchema = z.object({
  productId: idSchema,
});

export const variantIdParamSchema = z.object({
  variantId: idSchema,
});

export const discountIdParamSchema = z.object({
  discountId: idSchema,
});

export const companyIdParamSchema = z.object({
  companyId: idSchema,
});

export const createProductDiscountSchema = z.object({
  company_id: idSchema.optional(),
  companyId: idSchema.optional(),
  product_id: idSchema,
  variant_id: optionalIdSchema.default(null),
  discount_id: idSchema,
  is_primary: z.preprocess(toBool, z.boolean()).optional().default(false),
  is_active: z.preprocess(toBool, z.boolean()).optional().default(true),
  created_by: optionalIdSchema,
});

export const updateProductDiscountSchema = z
  .object({
    discount_id: idSchema.optional(),
    is_primary: z.preprocess(
      (val) => (val === undefined ? undefined : toBool(val)),
      z.boolean().optional()
    ),
    is_active: z.preprocess(
      (val) => (val === undefined ? undefined : toBool(val)),
      z.boolean().optional()
    ),
    updated_by: optionalIdSchema,
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const updateProductDiscountStatusSchema = z.object({
  is_active: z.preprocess(toBool, z.boolean()),
});

export const bulkAssignDiscountSchema = z.object({
  company_id: idSchema.optional(),
  companyId: idSchema.optional(),
  discount_id: idSchema,
  product_ids: z
    .array(idSchema)
    .min(1, 'At least one product ID must be provided'),
  is_primary: z.preprocess(toBool, z.boolean()).optional().default(false),
  is_active: z.preprocess(toBool, z.boolean()).optional().default(true),
});

export const resolveDiscountQuerySchema = z.object({
  company_id: idSchema.optional(),
  companyId: idSchema.optional(),
  product_id: idSchema,
  variant_id: optionalIdSchema,
  amount: z.coerce.number().positive().optional(),
  quantity: z.coerce.number().positive().default(1),
  as_of: datetimeSchema,
});

const sortFieldEnum = z.enum(Object.values(PRODUCT_DISCOUNT_SORT_FIELDS));

export const getProductDiscountsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  sort_by: sortFieldEnum.default(PRODUCT_DISCOUNT_SORT_FIELDS.ID),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
  company_id: idSchema.optional(),
  companyId: idSchema.optional(),
  product_id: idSchema.optional(),
  variant_id: z
    .union([z.string(), z.number()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null || val === '' || val === 'null') return null;
      return String(val);
    }),
  discount_id: idSchema.optional(),
  is_primary: z.preprocess(toOptionalBool, z.boolean().optional()).optional(),
  is_active: z.preprocess(toOptionalBool, z.boolean().optional()).optional(),
  search: z.string().trim().optional(),
});

export const getAllProductDiscountsQuerySchema = z.object({
  sort_by: sortFieldEnum.default(PRODUCT_DISCOUNT_SORT_FIELDS.ID),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
  company_id: idSchema.optional(),
  companyId: idSchema.optional(),
  product_id: idSchema.optional(),
  variant_id: z
    .union([z.string(), z.number()])
    .optional()
    .transform((val) => {
      if (val === undefined) return undefined;
      if (val === null || val === '' || val === 'null') return null;
      return String(val);
    }),
  discount_id: idSchema.optional(),
  is_primary: z.preprocess(toOptionalBool, z.boolean().optional()).optional(),
  is_active: z.preprocess(toOptionalBool, z.boolean().optional()).optional(),
  search: z.string().trim().optional(),
});

export const getProductDiscountStatsQuerySchema = z.object({
  company_id: idSchema.optional(),
  companyId: idSchema.optional(),
});

export const scopedProductDiscountFilterQuerySchema = z.object({
  company_id: idSchema.optional(),
  companyId: idSchema.optional(),
  is_primary: z.preprocess(toOptionalBool, z.boolean().optional()).optional(),
  is_active: z.preprocess(toOptionalBool, z.boolean().optional()).optional(),
  search: z.string().trim().optional(),
});
