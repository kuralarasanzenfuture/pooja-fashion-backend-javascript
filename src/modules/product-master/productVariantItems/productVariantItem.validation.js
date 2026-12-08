import { z } from 'zod';
import { VARIANT_ITEM_SORT_FIELDS } from './productVariantItem.types.js';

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

export const createVariantItemSchema = z.object({
  company_id: z.coerce.number().int().positive().optional(),
  product_id: z.coerce.number().int().positive('Product ID must be a positive integer').optional(),
  variant_id: z.coerce.number().int().positive('Variant ID must be a positive integer'),
  size_group_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  size_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  sku: z.preprocess(
    (v) => (typeof v === 'string' && !v.trim() ? undefined : v),
    z.string().trim().min(1, 'SKU must be at least 1 character').max(100, 'SKU cannot exceed 100 characters').optional()
  ),
  unit_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  track_stock: z.preprocess(booleanPreprocess, z.boolean()).default(true),
  allow_negative_stock: z.preprocess(booleanPreprocess, z.boolean()).default(false),
  is_default: z.preprocess(booleanPreprocess, z.boolean()).default(false),
  is_active: z.preprocess(booleanPreprocess, z.boolean()).default(true),
  created_by: z.coerce.number().int().positive().nullable().optional(),
});

export const updateVariantItemSchema = z.object({
  size_group_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  size_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  sku: z.preprocess(
    (v) => (typeof v === 'string' && !v.trim() ? undefined : v),
    z.string().trim().min(1, 'SKU must be at least 1 character').max(100, 'SKU cannot exceed 100 characters').optional()
  ),
  unit_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  track_stock: z.preprocess(booleanPreprocess, z.boolean()).optional(),
  allow_negative_stock: z.preprocess(booleanPreprocess, z.boolean()).optional(),
  is_default: z.preprocess(booleanPreprocess, z.boolean()).optional(),
  is_active: z.preprocess(booleanPreprocess, z.boolean()).optional(),
  updated_by: z.coerce.number().int().positive().nullable().optional(),
});

export const updateStatusSchema = z.object({
  is_active: z.preprocess(booleanPreprocess, z.boolean({ required_error: 'is_active is required' })),
});

export const variantItemIdParamSchema = z.object({
  id: z.coerce.number().int().positive('Item ID must be a positive integer'),
});

export const productIdParamSchema = z.object({
  productId: z.coerce.number().int().positive('Product ID must be a positive integer'),
});

export const variantIdParamSchema = z.object({
  variantId: z.coerce.number().int().positive('Variant ID must be a positive integer'),
});

export const skuParamSchema = z.object({
  companyId: z.coerce.number().int().positive('Company ID must be a positive integer'),
  sku: z.string().trim().min(1, 'SKU is required'),
});

export const getVariantItemsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  company_id: z.coerce.number().int().positive().optional(),
  product_id: z.coerce.number().int().positive().optional(),
  variant_id: z.coerce.number().int().positive().optional(),
  size_group_id: z.coerce.number().int().positive().optional(),
  size_id: z.coerce.number().int().positive().optional(),
  unit_id: z.coerce.number().int().positive().optional(),
  is_default: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
  is_active: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
  search: z.string().trim().optional(),
  sortBy: z.enum(VARIANT_ITEM_SORT_FIELDS).default('sku'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('asc'),
});

export default {
  createVariantItemSchema,
  updateVariantItemSchema,
  updateStatusSchema,
  variantItemIdParamSchema,
  productIdParamSchema,
  variantIdParamSchema,
  skuParamSchema,
  getVariantItemsQuerySchema,
};
