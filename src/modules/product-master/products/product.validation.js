import { z } from 'zod';
import { PRODUCT_SORT_FIELDS } from './product.types.js';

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

const optionalStringPreprocess = (val) => {
  if (val === null || val === undefined || val === '' || val === 'null') return undefined;
  return val;
};

export const nestedBarcodeSchema = z.object({
  barcode: z
    .string()
    .trim()
    .min(1, 'Barcode must be at least 1 character')
    .max(100, 'Barcode cannot exceed 100 characters')
    .regex(/^[A-Za-z0-9_.-]+$/, 'Barcode must contain only alphanumeric characters, hyphens, periods, or underscores')
    .optional(),
  barcode_type: z
    .string()
    .trim()
    .toUpperCase()
    .default('INTERNAL'),
  is_primary: z.preprocess(booleanPreprocess, z.boolean()).default(true),
  is_active: z.preprocess(booleanPreprocess, z.boolean()).default(true),
});

export const nestedPriceSchema = z
  .object({
    id: z.coerce.number().int().positive().optional(),
    price_type: z.string().trim().default('RETAIL'),
    purchase_price: z.coerce.number().min(0, 'Purchase price cannot be negative').nullable().optional(),
    cost_price: z.coerce.number().min(0, 'Cost price cannot be negative').nullable().optional(),
    mrp: z.coerce.number().min(0, 'MRP cannot be negative').nullable().optional(),
    selling_price: z.coerce.number().min(0, 'Selling price cannot be negative').nullable().optional(),
    min_selling_price: z.coerce.number().min(0, 'Min selling price cannot be negative').nullable().optional(),
    currency_code: z.string().trim().length(3, 'Currency code must be 3 characters').default('INR'),
    effective_from: z.string().datetime().or(z.date()).or(z.string()).nullable().optional(),
    effective_to: z.string().datetime().or(z.date()).or(z.string()).nullable().optional(),
    is_active: z.preprocess(booleanPreprocess, z.boolean()).default(true),
  })
  .superRefine((data, ctx) => {
    const validPriceTypes = ['RETAIL', 'WHOLESALE', 'SPECIAL', 'ONLINE'];
    if (!validPriceTypes.includes((data.price_type || '').toUpperCase())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Invalid price type. Allowed: RETAIL, WHOLESALE, SPECIAL, ONLINE',
        path: ['price_type'],
      });
    }
    if (data.mrp != null && data.selling_price != null && Number(data.selling_price) > Number(data.mrp)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Selling price cannot exceed MRP',
        path: ['selling_price'],
      });
    }
    if (data.selling_price != null && data.min_selling_price != null && Number(data.min_selling_price) > Number(data.selling_price)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Minimum selling price exceeds selling price',
        path: ['min_selling_price'],
      });
    }
  })
  .passthrough();

const filterValidImagesPreprocess = (val) => {
  if (!Array.isArray(val)) return val;
  return val.filter(
    (im) => im && typeof im.image_url === 'string' && im.image_url.trim() && !im.image_url.startsWith('blob:')
  );
};

export const nestedImageSchema = z.object({
  id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  variant_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  variant_index: z.coerce.number().int().min(0).nullable().optional(),
  image_url: z.string().trim().min(1, 'Image URL is required'),
  image_key: z.string().trim().max(500).nullable().optional(),
  original_file_name: z.string().trim().max(255).nullable().optional(),
  mime_type: z.string().trim().max(100).nullable().optional(),
  file_size: z.coerce.number().int().min(0).nullable().optional(),
  width: z.coerce.number().int().positive().nullable().optional(),
  height: z.coerce.number().int().positive().nullable().optional(),
  alt_text: z.string().trim().max(255).nullable().optional(),
  display_order: z.coerce.number().int().min(0).default(0),
  is_primary: z.preprocess(booleanPreprocess, z.boolean()).default(false),
  is_active: z.preprocess(booleanPreprocess, z.boolean()).default(true),
}).passthrough();

export const nestedTaxSchema = z.object({
  variant_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  tax_id: z.coerce.number().int().positive('Tax ID is required'),
  is_primary: z.preprocess(booleanPreprocess, z.boolean()).default(true),
  effective_from: z.string().datetime().or(z.date()).nullable().optional(),
  effective_to: z.string().datetime().or(z.date()).nullable().optional(),
  is_active: z.preprocess(booleanPreprocess, z.boolean()).default(true),
}).passthrough();

export const nestedVariantItemSchema = z
  .object({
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
  })
  .superRefine((item, ctx) => {
    if (item.size_id != null && item.size_group_id == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Size without size group is not allowed',
        path: ['size_group_id'],
      });
    }
    if (Array.isArray(item.prices) && item.prices.length > 1) {
      const seen = new Set();
      for (let pIdx = 0; pIdx < item.prices.length; pIdx++) {
        const pt = (item.prices[pIdx].price_type || 'RETAIL').toUpperCase();
        if (seen.has(pt)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Duplicate price type in initial item payload: '${pt}' appears multiple times`,
            path: ['prices', pIdx, 'price_type'],
          });
        }
        seen.add(pt);
      }
    }
  })
  .passthrough();

export const nestedVariantSchema = z
  .object({
    id: z.coerce.number().int().positive().optional(),
    variant_code: z.preprocess(optionalStringPreprocess, z.string().trim().max(100).nullable().optional()),
    variant_name: z.string().trim().max(255).nullable().optional(),
    color_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
    material_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
    model_no: z.string().trim().max(100).nullable().optional(),
    style_code: z.string().trim().max(100).nullable().optional(),
    is_default: z.preprocess(booleanPreprocess, z.boolean()).default(false),
    is_active: z.preprocess(booleanPreprocess, z.boolean()).default(true),

    // Level 3 variant items (SKU, size, unit, inventory settings)
    items: z.array(nestedVariantItemSchema).optional(),

    // Backward compatibility: variant-level SKU / size / unit
    sku: z.preprocess(
      optionalStringPreprocess,
      z
        .string()
        .trim()
        .min(1, 'SKU must be at least 1 character')
        .max(100, 'SKU cannot exceed 100 characters')
        .optional()
    ),
    size_group_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
    size_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
    unit_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
    weight: z.coerce.number().min(0).nullable().optional(),
    track_stock: z.preprocess(booleanPreprocess, z.boolean()).default(true),
    allow_negative_stock: z.preprocess(booleanPreprocess, z.boolean()).default(false),

    barcodes: z.array(nestedBarcodeSchema).optional().default([]),
    prices: z.array(nestedPriceSchema).optional().default([]),
    images: z.array(nestedImageSchema).optional().default([]),
    taxes: z.array(nestedTaxSchema).optional().default([]),
  })
  .superRefine((v, ctx) => {
    // Empty variant items check: if items key was explicitly supplied, it cannot be empty
    if (v.items !== undefined && Array.isArray(v.items) && v.items.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Empty variant items: variant items cannot be empty',
        path: ['items'],
      });
    }

    // Size without size group
    if (v.size_id != null && v.size_group_id == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Size without size group is not allowed',
        path: ['size_group_id'],
      });
    }

    if (Array.isArray(v.items) && v.items.length > 0) {
      const defaultItems = v.items.filter((it) => it.is_default === true);
      if (defaultItems.length > 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Two default items in one variant: only one item per variant can be set as default',
          path: ['items'],
        });
      }
      if (defaultItems.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'No default item in a variant: at least one item in each variant must be marked as default',
          path: ['items'],
        });
      }

      // Duplicate size combination check
      const seenSizes = new Set();
      for (let i = 0; i < v.items.length; i++) {
        const it = v.items[i];
        if (it.size_id != null) {
          if (seenSizes.has(it.size_id)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Duplicate size combination in variant: size ID ${it.size_id} appears multiple times`,
              path: ['items', i, 'size_id'],
            });
          }
          seenSizes.add(it.size_id);
        }
      }
    }

    if (Array.isArray(v.prices) && v.prices.length > 1) {
      const seenTypes = new Set();
      for (let pIdx = 0; pIdx < v.prices.length; pIdx++) {
        const pt = (v.prices[pIdx].price_type || 'RETAIL').toUpperCase();
        if (seenTypes.has(pt)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Duplicate price type in initial item payload: '${pt}' appears multiple times`,
            path: ['prices', pIdx, 'price_type'],
          });
        }
        seenTypes.add(pt);
      }
    }
  })
  .passthrough();

const flattenProductPreprocess = (val) => {
  if (val && typeof val === 'object') {
    let variants = val.variants;
    if (val.product && typeof val.product === 'object') {
      variants = val.variants ?? val.product.variants;
    }

    if (val.product && typeof val.product === 'object') {
      return {
        ...val.product,
        company_id: val.company_id ?? val.product.company_id,
        variants,
        images: val.images ?? val.product.images,
        taxes: val.taxes ?? val.product.taxes,
        barcodes: val.barcodes ?? val.product.barcodes,
        prices: val.prices ?? val.product.prices,
        barcode_settings: val.barcode_settings ?? val.product.barcode_settings,
      };
    }

    return {
      ...val,
      variants,
    };
  }
  return val;
};

export const createProductSchema = z.preprocess(
  flattenProductPreprocess,
  z.object({
    company_id: z.coerce
      .number()
      .int('Company ID must be an integer')
      .positive('Company ID must be a positive integer')
      .optional(),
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
      z.coerce.number().int().positive('Subcategory ID must be a positive integer').nullable().optional()
    ),
    brand_id: z.preprocess(
      optionalNullableIdPreprocess,
      z.coerce.number().int().positive('Brand ID must be a positive integer').nullable().optional()
    ),
    product_type_id: z.preprocess(
      optionalNullableIdPreprocess,
      z.coerce.number().int().positive('Product type ID must be a positive integer').nullable().optional()
    ),
    size_group_id: z.preprocess(
      optionalNullableIdPreprocess,
      z.coerce.number().int().positive().nullable().optional()
    ),
    description: z.string().trim().nullable().optional(),
    short_description: z.string().trim().max(500, 'Short description cannot exceed 500 characters').nullable().optional(),
    manufacturer_name: z.string().trim().max(150, 'Manufacturer name cannot exceed 150 characters').nullable().optional(),
    manufacturer_part_no: z.string().trim().max(100, 'Manufacturer part no cannot exceed 100 characters').nullable().optional(),
    default_unit_id: z.coerce
      .number({ required_error: 'Default unit ID is required' })
      .int('Default unit ID must be an integer')
      .positive('Default unit ID must be a positive integer'),
    is_variant_product: z.preprocess(booleanPreprocess, z.boolean()).default(true),
    track_stock: z.preprocess(booleanPreprocess, z.boolean()).default(true),
    allow_negative_stock: z.preprocess(booleanPreprocess, z.boolean()).default(false),
    is_active: z.preprocess(booleanPreprocess, z.boolean()).default(true),
    created_by: z.coerce.number().int().positive().nullable().optional(),

    // Composite nested arrays for single module creation (optional - allows creating simple product in products table directly)
    variants: z
      .array(nestedVariantSchema)
      .optional()
      .superRefine((vars, ctx) => {
        if (vars === undefined) return;
        if (!Array.isArray(vars) || vars.length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Missing variants: at least one variant is required',
          });
          return;
        }
        const defaults = vars.filter((v) => v.is_default === true);
        if (defaults.length > 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Two default variants: only one variant can be marked as default',
          });
        }
        if (defaults.length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'No default variant: at least one variant must be marked as default',
          });
        }
      }),
    images: z.preprocess(filterValidImagesPreprocess, z.array(nestedImageSchema).optional().default([])),
    taxes: z.array(nestedTaxSchema).optional(),
    barcodes: z.array(nestedBarcodeSchema).optional(),
    prices: z.array(nestedPriceSchema).optional(),
    barcode_settings: z.any().optional(),
  }).passthrough()
);

export const updateProductSchema = z.object({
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
    .string()
    .trim()
    .min(1, 'Product name must be at least 1 character')
    .max(255, 'Product name cannot exceed 255 characters')
    .optional(),
  category_id: z.coerce
    .number()
    .int('Category ID must be an integer')
    .positive('Category ID must be a positive integer')
    .optional(),
  subcategory_id: z.preprocess(
    optionalNullableIdPreprocess,
    z.coerce.number().int().positive('Subcategory ID must be a positive integer').nullable().optional()
  ),
  brand_id: z.preprocess(
    optionalNullableIdPreprocess,
    z.coerce.number().int().positive('Brand ID must be a positive integer').nullable().optional()
  ),
  product_type_id: z.preprocess(
    optionalNullableIdPreprocess,
    z.coerce.number().int().positive('Product type ID must be a positive integer').nullable().optional()
  ),
  description: z.string().trim().nullable().optional(),
  short_description: z.string().trim().max(500, 'Short description cannot exceed 500 characters').nullable().optional(),
  manufacturer_name: z.string().trim().max(150, 'Manufacturer name cannot exceed 150 characters').nullable().optional(),
  manufacturer_part_no: z.string().trim().max(100, 'Manufacturer part no cannot exceed 100 characters').nullable().optional(),
  default_unit_id: z.coerce
    .number()
    .int('Default unit ID must be an integer')
    .positive('Default unit ID must be a positive integer')
    .optional(),
  is_variant_product: z.preprocess(booleanPreprocess, z.boolean()).optional(),
  track_stock: z.preprocess(booleanPreprocess, z.boolean()).optional(),
  allow_negative_stock: z.preprocess(booleanPreprocess, z.boolean()).optional(),
  is_active: z.preprocess(booleanPreprocess, z.boolean()).optional(),
  images: z.preprocess(filterValidImagesPreprocess, z.array(nestedImageSchema).optional()),
  updated_by: z.coerce.number().int().positive().nullable().optional(),
}).passthrough();

export const updateStatusSchema = z.object({
  is_active: z.preprocess(
    booleanPreprocess,
    z.boolean({ required_error: 'is_active is required' })
  ),
});

export const productIdParamSchema = z.object({
  id: z.coerce.number().int().positive('Product ID must be a positive integer'),
});

export const companyIdParamSchema = z.object({
  companyId: z.coerce.number().int().positive('Company ID must be a positive integer'),
});

export const productCodeParamSchema = z.object({
  companyId: z.coerce.number().int().positive('Company ID must be a positive integer'),
  productCode: z.string().trim().min(1, 'Product code is required'),
});

export const getAllProductsQuerySchema = z.object({
  company_id: z.coerce.number().int().positive().optional(),
  companyId: z.coerce.number().int().positive().optional(),
  is_active: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
  category_id: z.coerce.number().int().positive().optional(),
  brand_id: z.coerce.number().int().positive().optional(),
});

export const checkProductCodeQuerySchema = z.object({
  company_id: z.coerce.number().int().positive().optional(),
  companyId: z.coerce.number().int().positive().optional(),
  code: z.string().trim().min(1, 'Product code is required'),
  exclude_id: z.coerce.number().int().positive().optional(),
});

export const getProductsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
  company_id: z.coerce.number().int().positive().optional(),
  companyId: z.coerce.number().int().positive().optional(),
  category_id: z.coerce.number().int().positive().optional(),
  subcategory_id: z.coerce.number().int().positive().optional(),
  brand_id: z.coerce.number().int().positive().optional(),
  product_type_id: z.coerce.number().int().positive().optional(),
  default_unit_id: z.coerce.number().int().positive().optional(),
  is_variant_product: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
  track_stock: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
  allow_negative_stock: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
  is_active: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
  stock_status: z.enum(['in_stock', 'low_stock', 'out_of_stock']).optional(),
  search: z.string().trim().optional(),
  sortBy: z.enum(PRODUCT_SORT_FIELDS).default('product_name'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('asc'),
  include: z.string().trim().optional(),
  full: z.preprocess(optionalBooleanPreprocess, z.boolean().optional()).optional(),
});

// Schemas for sub-resources on /api/product-master/products/:id/...
export const addProductVariantSchema = nestedVariantSchema;

export const addProductVariantItemSchema = z.object({
  size_group_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  size_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  sku: z.string().trim().min(1, 'SKU must be at least 1 character').max(100, 'SKU cannot exceed 100 characters').optional(),
  unit_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  track_stock: z.preprocess(booleanPreprocess, z.boolean()).default(true),
  allow_negative_stock: z.preprocess(booleanPreprocess, z.boolean()).default(false),
  is_default: z.preprocess(booleanPreprocess, z.boolean()).default(false),
  is_active: z.preprocess(booleanPreprocess, z.boolean()).default(true),
});

export const updateProductVariantItemSchema = z.object({
  size_group_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  size_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  sku: z.string().trim().min(1, 'SKU must be at least 1 character').max(100, 'SKU cannot exceed 100 characters').optional(),
  unit_id: z.preprocess(optionalNullableIdPreprocess, z.coerce.number().int().positive().nullable().optional()),
  track_stock: z.preprocess(booleanPreprocess, z.boolean()).optional(),
  allow_negative_stock: z.preprocess(booleanPreprocess, z.boolean()).optional(),
  is_default: z.preprocess(booleanPreprocess, z.boolean()).optional(),
  is_active: z.preprocess(booleanPreprocess, z.boolean()).optional(),
});

export const variantIdParamSchema = z.object({
  id: z.coerce.number().int().positive('Product ID must be a positive integer'),
  variantId: z.coerce.number().int().positive('Variant ID must be a positive integer'),
});

export const variantItemParamSchema = z.object({
  id: z.coerce.number().int().positive('Product ID must be a positive integer'),
  variantId: z.coerce.number().int().positive('Variant ID must be a positive integer'),
  itemId: z.coerce.number().int().positive('Item ID must be a positive integer'),
});

export const addProductBarcodeSchema = nestedBarcodeSchema.extend({
  variant_id: z.coerce.number().int().positive('Variant ID must be a positive integer').optional(),
});

export const addProductPriceSchema = nestedPriceSchema.extend({
  variant_id: z.coerce.number().int().positive('Variant ID must be a positive integer').optional(),
});

export const addProductImageSchema = nestedImageSchema;

export const addProductTaxSchema = nestedTaxSchema;

export default {
  createProductSchema,
  updateProductSchema,
  updateStatusSchema,
  productIdParamSchema,
  companyIdParamSchema,
  productCodeParamSchema,
  variantIdParamSchema,
  variantItemParamSchema,
  getProductsQuerySchema,
  getAllProductsQuerySchema,
  checkProductCodeQuerySchema,
  nestedVariantItemSchema,
  nestedVariantSchema,
  nestedBarcodeSchema,
  nestedPriceSchema,
  nestedImageSchema,
  nestedTaxSchema,
  addProductVariantSchema,
  addProductVariantItemSchema,
  updateProductVariantItemSchema,
  addProductBarcodeSchema,
  addProductPriceSchema,
  addProductImageSchema,
  addProductTaxSchema,
};
