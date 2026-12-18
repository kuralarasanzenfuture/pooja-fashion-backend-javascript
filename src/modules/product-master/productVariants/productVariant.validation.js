import { z } from 'zod';
import { PRODUCT_VARIANT_SORT_FIELDS } from './productVariant.types.js';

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

const optionalNullableIdPreprocess = (val) => {
  if (val === null || val === undefined || val === '' || val === 'null') return null;
  return val;
};

const optionalNullableNumberPreprocess = (val) => {
  if (val === null || val === undefined || val === '' || val === 'null') return null;
  return Number(val);
};

const optionalStringPreprocess = (val) => {
  if (val === null || val === undefined) return undefined;
  const s = String(val).trim();
  return s === '' ? undefined : s;
};

const optionalNullableStringPreprocess = (val) => {
  if (val === null || val === undefined) return undefined;
  const s = String(val).trim();
  return s === '' ? null : s;
};

const nestedInitialPriceSchema = z.object({
  price_type: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => ['RETAIL', 'WHOLESALE', 'SPECIAL', 'ONLINE'].includes(v), {
      message: 'price_type must be RETAIL, WHOLESALE, SPECIAL, or ONLINE',
    })
    .default('RETAIL'),
  purchase_price: z.preprocess(optionalNullableNumberPreprocess, z.coerce.number().min(0).nullable().optional()),
  cost_price: z.preprocess(optionalNullableNumberPreprocess, z.coerce.number().min(0).nullable().optional()),
  mrp: z.preprocess(optionalNullableNumberPreprocess, z.coerce.number().min(0).nullable().optional()),
  selling_price: z.preprocess(optionalNullableNumberPreprocess, z.coerce.number().min(0).nullable().optional()),
  min_selling_price: z.preprocess(optionalNullableNumberPreprocess, z.coerce.number().min(0).nullable().optional()),
  currency_code: z.string().trim().length(3).toUpperCase().default('INR'),
  reason: z.preprocess(optionalNullableStringPreprocess, z.string().max(255).nullable().optional()),
});

const nestedItemInputSchema = z.object({
  size_group_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  size_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  sku: z.preprocess(optionalStringPreprocess, z.string().max(100).transform((v) => v.toUpperCase()).optional()),
  unit_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  track_stock: z.preprocess(booleanPreprocess, z.boolean()).default(true),
  allow_negative_stock: z.preprocess(booleanPreprocess, z.boolean()).default(false),
  is_default: z.preprocess(booleanPreprocess, z.boolean()).default(false),
  is_active: z.preprocess(booleanPreprocess, z.boolean()).default(true),
  prices: z.array(nestedInitialPriceSchema).optional(),
});

export const createProductVariantSchema = z.object({
  company_id: z.preprocess(
    optionalNullableIdPreprocess,
    z.coerce.number().int('Company ID must be an integer').positive('Company ID must be a positive integer').optional()
  ),
  product_id: z.coerce
    .number({ required_error: 'Product ID is required' })
    .int('Product ID must be an integer')
    .positive('Product ID must be a positive integer'),
  sku: z.preprocess(
    optionalStringPreprocess,
    z
      .string()
      .trim()
      .min(1, 'SKU must be at least 1 character')
      .max(100, 'SKU cannot exceed 100 characters')
      .regex(/^[A-Za-z0-9_.-]+$/, 'SKU must contain only alphanumeric characters, hyphens, periods, and underscores')
      .transform((val) => val.toUpperCase())
      .optional()
  ),
  variant_code: z.preprocess(
    optionalNullableStringPreprocess,
    z.string().trim().max(100, 'Variant code cannot exceed 100 characters').nullable().optional()
  ),
  variant_name: z.preprocess(
    optionalNullableStringPreprocess,
    z.string().trim().max(255, 'Variant name cannot exceed 255 characters').nullable().optional()
  ),
  size_group_id: z.preprocess(
    optionalNullableIdPreprocess,
    z.coerce.number().int().positive('Size group ID must be a positive integer').nullable().optional()
  ),
  size_id: z.preprocess(
    optionalNullableIdPreprocess,
    z.coerce.number().int().positive('Size ID must be a positive integer').nullable().optional()
  ),
  selected_size_ids: z.array(z.coerce.number().int().positive()).optional(),
  items: z.array(nestedItemInputSchema).optional(),
  color_id: z.preprocess(
    optionalNullableIdPreprocess,
    z.coerce.number().int().positive('Color ID must be a positive integer').nullable().optional()
  ),
  material_id: z.preprocess(
    optionalNullableIdPreprocess,
    z.coerce.number().int().positive('Material ID must be a positive integer').nullable().optional()
  ),
  unit_id: z.preprocess(
    optionalNullableIdPreprocess,
    z.coerce.number().int().positive('Unit ID must be a positive integer').nullable().optional()
  ),
  model_no: z.preprocess(
    optionalNullableStringPreprocess,
    z.string().trim().max(100, 'Model number cannot exceed 100 characters').nullable().optional()
  ),
  style_code: z.preprocess(
    optionalNullableStringPreprocess,
    z.string().trim().max(100, 'Style code cannot exceed 100 characters').nullable().optional()
  ),
  weight: z.preprocess(
    optionalNullableNumberPreprocess,
    z.coerce.number().min(0, 'Weight must be non-negative').nullable().optional()
  ),
  track_stock: z.preprocess(booleanPreprocess, z.boolean()).default(true),
  allow_negative_stock: z.preprocess(booleanPreprocess, z.boolean()).default(false),
  is_default: z.preprocess(booleanPreprocess, z.boolean()).default(false),
  is_active: z.preprocess(booleanPreprocess, z.boolean()).default(true),

  // Optional initial barcode (auto-generated by backend if omitted)
  barcode: z.preprocess(optionalStringPreprocess, z.string().max(100).optional()),
  barcode_type: z.preprocess(optionalStringPreprocess, z.string().max(30).toUpperCase().optional()),

  // Optional initial pricing (flat or array)
  price_type: z.preprocess(optionalStringPreprocess, z.string().max(30).toUpperCase().optional()),
  purchase_price: z.preprocess(optionalNullableNumberPreprocess, z.coerce.number().min(0).nullable().optional()),
  cost_price: z.preprocess(optionalNullableNumberPreprocess, z.coerce.number().min(0).nullable().optional()),
  mrp: z.preprocess(optionalNullableNumberPreprocess, z.coerce.number().min(0).nullable().optional()),
  selling_price: z.preprocess(optionalNullableNumberPreprocess, z.coerce.number().min(0).nullable().optional()),
  min_selling_price: z.preprocess(optionalNullableNumberPreprocess, z.coerce.number().min(0).nullable().optional()),
  prices: z.array(nestedInitialPriceSchema).optional(),

  // Optional initial tax link
  tax_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),

  created_by: z.coerce.number().int().positive().nullable().optional(),
});

export const updateProductVariantSchema = z.object({
  company_id: z.coerce.number().int().positive().optional(),
  product_id: z.coerce.number().int().positive().optional(),
  sku: z.preprocess(
    optionalStringPreprocess,
    z
      .string()
      .trim()
      .min(1, 'SKU must be at least 1 character')
      .max(100, 'SKU cannot exceed 100 characters')
      .regex(/^[A-Za-z0-9_.-]+$/, 'SKU must contain only alphanumeric characters, hyphens, periods, and underscores')
      .transform((val) => val.toUpperCase())
      .optional()
  ),
  variant_code: z.preprocess(optionalNullableStringPreprocess, z.string().trim().max(100).nullable().optional()),
  variant_name: z.preprocess(optionalNullableStringPreprocess, z.string().trim().max(255).nullable().optional()),
  size_group_id: z.preprocess(
    optionalNullableIdPreprocess,
    z.coerce.number().int().positive('Size group ID must be a positive integer').nullable().optional()
  ),
  size_id: z.preprocess(
    optionalNullableIdPreprocess,
    z.coerce.number().int().positive('Size ID must be a positive integer').nullable().optional()
  ),
  color_id: z.preprocess(
    optionalNullableIdPreprocess,
    z.coerce.number().int().positive('Color ID must be a positive integer').nullable().optional()
  ),
  material_id: z.preprocess(
    optionalNullableIdPreprocess,
    z.coerce.number().int().positive('Material ID must be a positive integer').nullable().optional()
  ),
  unit_id: z.preprocess(
    optionalNullableIdPreprocess,
    z.coerce.number().int().positive('Unit ID must be a positive integer').nullable().optional()
  ),
  model_no: z.preprocess(optionalNullableStringPreprocess, z.string().trim().max(100).nullable().optional()),
  style_code: z.preprocess(optionalNullableStringPreprocess, z.string().trim().max(100).nullable().optional()),
  weight: z.preprocess(
    optionalNullableNumberPreprocess,
    z.coerce.number().min(0, 'Weight must be non-negative').nullable().optional()
  ),
  track_stock: z.preprocess(booleanPreprocess, z.boolean()).optional(),
  allow_negative_stock: z.preprocess(booleanPreprocess, z.boolean()).optional(),
  is_default: z.preprocess(booleanPreprocess, z.boolean()).optional(),
  is_active: z.preprocess(booleanPreprocess, z.boolean()).optional(),
  updated_by: z.coerce.number().int().positive().nullable().optional(),
});

export const updateStatusSchema = z.object({
  is_active: z.preprocess(
    booleanPreprocess,
    z.boolean({ required_error: 'is_active is required' })
  ),
});

export const setDefaultVariantSchema = z.object({
  is_default: z.preprocess(booleanPreprocess, z.boolean()).default(true),
});

export const variantIdParamSchema = z.object({
  id: z.coerce.number().int().positive('Variant ID must be a positive integer'),
});

export const productIdParamSchema = z.object({
  productId: z.coerce.number().int().positive('Product ID must be a positive integer'),
});

export const skuParamSchema = z.object({
  companyId: z.coerce.number().int().positive('Company ID must be a positive integer'),
  sku: z.string().trim().min(1, 'SKU is required'),
});

export const getProductVariantsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  company_id: z.coerce.number().int().positive().optional(),
  companyId: z.coerce.number().int().positive().optional(),
  product_id: z.coerce.number().int().positive().optional(),
  productId: z.coerce.number().int().positive().optional(),
  size_group_id: z.coerce.number().int().positive().optional(),
  size_id: z.coerce.number().int().positive().optional(),
  color_id: z.coerce.number().int().positive().optional(),
  material_id: z.coerce.number().int().positive().optional(),
  unit_id: z.coerce.number().int().positive().optional(),
  is_default: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
  track_stock: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
  allow_negative_stock: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
  is_active: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
  has_barcode: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
  has_price: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
  stock_status: z.enum(['in_stock', 'low_stock', 'out_of_stock']).optional(),
  search: z.string().trim().optional(),
  sortBy: z.enum(PRODUCT_VARIANT_SORT_FIELDS).default('id'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
});

export default {
  createProductVariantSchema,
  updateProductVariantSchema,
  updateStatusSchema,
  setDefaultVariantSchema,
  variantIdParamSchema,
  productIdParamSchema,
  skuParamSchema,
  getProductVariantsQuerySchema,
};
