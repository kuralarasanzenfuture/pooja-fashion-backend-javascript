import { z } from 'zod';
import {
  nestedPriceSchema,
  nestedBarcodeSchema,
  nestedImageSchema,
  nestedTaxSchema,
} from '../products/product.validation.js';

const filterValidImagesPreprocess = (val) => {
  if (!Array.isArray(val)) return val;
  return val.filter(
    (im) => im && typeof (typeof im === 'string' ? im : im.image_url) === 'string' && !String(im.image_url || im).startsWith('blob:')
  );
};

const booleanPreprocess = (val) => {
  if (val === 'true' || val === true || val === 1 || val === '1') return true;
  if (val === 'false' || val === false || val === 0 || val === '0') return false;
  return val;
};

const optionalNullableIdPreprocess = (val) => {
  if (val === null || val === undefined || val === '' || val === 'null') return null;
  return val;
};

const optionalStringPreprocess = (val) => {
  if (val === null || val === undefined) return undefined;
  const str = String(val).trim();
  return str === '' ? undefined : str;
};

export const addProductItemSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  size_group_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  size_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  sku: z.preprocess(
    optionalStringPreprocess,
    z
      .string()
      .trim()
      .min(1, 'SKU must be at least 1 character')
      .max(100, 'SKU cannot exceed 100 characters')
      .optional()
  ),
  unit_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  weight: z.coerce.number().min(0).nullable().optional(),
  track_stock: z.preprocess(booleanPreprocess, z.boolean()).default(true),
  allow_negative_stock: z.preprocess(booleanPreprocess, z.boolean()).default(false),
  is_default: z.preprocess(booleanPreprocess, z.boolean()).default(false),
  is_active: z.preprocess(booleanPreprocess, z.boolean()).default(true),
  prices: z.array(nestedPriceSchema).optional().default([]),
  barcodes: z.array(nestedBarcodeSchema).optional().default([]),
}).passthrough();

export const addProductVariantSchema = z.object({
  id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  variant_code: z.preprocess(optionalStringPreprocess, z.string().trim().max(100).nullable().optional()),
  variant_name: z.string().trim().max(255).nullable().optional(),
  variant_name_mode: z.enum(['AUTO', 'MANUAL']).default('AUTO'),
  sku: z.preprocess(optionalStringPreprocess, z.string().trim().max(100).optional()),
  color_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  material_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  size_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  size_group_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  unit_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  model_no: z.string().trim().max(100).nullable().optional(),
  style_code: z.string().trim().max(100).nullable().optional(),
  weight: z.coerce.number().min(0).nullable().optional(),
  track_stock: z.preprocess(booleanPreprocess, z.boolean()).default(true),
  allow_negative_stock: z.preprocess(booleanPreprocess, z.boolean()).default(false),
  is_default: z.preprocess(booleanPreprocess, z.boolean()).default(false),
  is_active: z.preprocess(booleanPreprocess, z.boolean()).default(true),
  selected_size_ids: z.array(z.any()).optional().default([]),
  prices: z.array(nestedPriceSchema).optional().default([]),
  barcodes: z.array(nestedBarcodeSchema).optional().default([]),
  images: z.preprocess(filterValidImagesPreprocess, z.array(nestedImageSchema).optional().default([])),
  items: z.array(addProductItemSchema).optional().default([]),
}).passthrough();

const normalizeCombinedPayload = (val) => {
  if (!val || typeof val !== 'object') return val;
  const productSection = val.product && typeof val.product === 'object' ? val.product : {};
  let variants = val.variants ?? productSection.variants ?? [];
  if (Array.isArray(variants) && variants.length === 0) {
    variants = [];
  }
  return {
    ...productSection,
    ...val,
    company_id: val.company_id ?? productSection.company_id,
    pricing_mode: val.pricing_mode || 'PRODUCT_DEFAULT',
    prices: val.prices ?? productSection.prices ?? [],
    variants,
    images: val.images ?? productSection.images ?? [],
    taxes: val.taxes ?? productSection.taxes ?? [],
    barcodes: val.barcodes ?? productSection.barcodes ?? [],
  };
};

export const combinedAddProductSchema = z.preprocess(
  normalizeCombinedPayload,
  z.object({
    company_id: z.coerce.number().int().positive().optional(),
    product_code: z.preprocess(
      optionalStringPreprocess,
      z
        .string()
        .trim()
        .min(1, 'Product code must be at least 1 character')
        .max(50, 'Product code cannot exceed 50 characters')
        .regex(/^[A-Za-z0-9_.-]+$/, 'Product code must contain only letters, numbers, hyphens, periods, and underscores')
        .transform((val) => val.toUpperCase())
        .optional()
    ),
    product_name: z
      .string({ required_error: 'Product name is required' })
      .trim()
      .min(1, 'Product name is required')
      .max(255, 'Product name cannot exceed 255 characters'),
    category_id: z.coerce
      .number({ required_error: 'Category ID is required' })
      .int('Category ID must be an integer')
      .positive('Category ID must be a positive integer'),
    subcategory_id: z.preprocess(
      optionalNullableIdPreprocess,
      z.coerce.number().int().positive().nullable().optional()
    ),
    brand_id: z.preprocess(
      optionalNullableIdPreprocess,
      z.coerce.number().int().positive().nullable().optional()
    ),
    product_type_id: z.preprocess(
      optionalNullableIdPreprocess,
      z.coerce.number().int().positive().nullable().optional()
    ),
    size_group_id: z.preprocess(
      optionalNullableIdPreprocess,
      z.coerce.number().int().positive().nullable().optional()
    ),
    default_unit_id: z.coerce
      .number({ required_error: 'Default unit ID is required' })
      .int('Default unit ID must be an integer')
      .positive('Default unit ID must be a positive integer'),
    description: z.string().trim().nullable().optional(),
    short_description: z.string().trim().max(500).nullable().optional(),
    manufacturer_name: z.string().trim().max(150).nullable().optional(),
    manufacturer_part_no: z.string().trim().max(100).nullable().optional(),
    is_variant_product: z.preprocess(booleanPreprocess, z.boolean()).default(true),
    track_stock: z.preprocess(booleanPreprocess, z.boolean()).default(true),
    allow_negative_stock: z.preprocess(booleanPreprocess, z.boolean()).default(false),
    is_active: z.preprocess(booleanPreprocess, z.boolean()).default(true),
    created_by: z.coerce.number().int().positive().nullable().optional(),

    // Pricing Mode & Level Options
    pricing_mode: z.enum(['PRODUCT_DEFAULT', 'VARIANT_OVERRIDE', 'HYBRID']).default('PRODUCT_DEFAULT'),
    prices: z.array(nestedPriceSchema).optional().default([]),
    variants: z.array(addProductVariantSchema).optional().default([]),
    images: z.preprocess(filterValidImagesPreprocess, z.array(nestedImageSchema).optional().default([])),
    taxes: z.array(nestedTaxSchema).optional().default([]),
    barcodes: z.array(nestedBarcodeSchema).optional().default([]),
  }).passthrough()
);

export default {
  combinedAddProductSchema,
  addProductVariantSchema,
  addProductItemSchema,
};
