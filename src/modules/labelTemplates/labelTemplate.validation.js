import { z } from 'zod';
import {
  LABEL_TEMPLATE_CATEGORIES,
  LABEL_PRICE_GROUPS,
  LABEL_TEMPLATE_SORT_FIELDS,
} from './labelTemplate.types.js';

const boolOpt = z.preprocess(
  (v) => (v === 'true' || v === true || v === 1 || v === '1' ? true : v === 'false' || v === false || v === 0 || v === '0' ? false : undefined),
  z.boolean().optional()
);

export const createLabelTemplateSchema = z.object({
  company_id: z.coerce.number().int().positive().optional(),
  template_code: z.string().trim().min(2).max(50).optional(),
  template_name: z.string().trim().min(2, 'Label template name is required').max(140),
  category: z.enum(LABEL_TEMPLATE_CATEGORIES).default('custom'),
  preset_id: z.string().trim().max(60).default('roll_50x25'),
  print_target: z.enum(['sheet', 'roll']).default('sheet'),

  label_width_mm: z.coerce.number().min(10).max(210).default(50),
  label_height_mm: z.coerce.number().min(8).max(297).default(25),
  cols: z.coerce.number().int().min(1).max(12).default(1),
  rows: z.coerce.number().int().min(1).max(24).default(1),
  gap_mm: z.coerce.number().min(0).max(20).default(2),
  page_margin_mm: z.coerce.number().min(0).max(30).default(6),

  price_group: z.enum(LABEL_PRICE_GROUPS).default('RETAIL'),

  show_business_image: z.boolean().default(false),
  business_image_size: z.coerce.number().int().min(12).max(60).default(20),
  image_source: z.enum(['company_logo', 'product_image']).default('company_logo'),

  show_barcode: z.boolean().default(true),
  barcode_height: z.coerce.number().int().min(12).max(72).default(26),
  show_qr_code: z.boolean().default(false),
  qr_size: z.coerce.number().int().min(20).max(90).default(34),

  show_product_name: z.boolean().default(true),
  product_name_size: z.coerce.number().int().min(7).max(24).default(9),
  show_sku: z.boolean().default(false),
  sku_size: z.coerce.number().int().min(6).max(20).default(8),
  show_variation: z.boolean().default(true),
  variation_size: z.coerce.number().int().min(6).max(20).default(8),
  show_price: z.boolean().default(true),
  price_size: z.coerce.number().int().min(7).max(26).default(10),

  show_business_name: z.boolean().default(true),
  business_name_size: z.coerce.number().int().min(7).max(22).default(9),
  custom_business_name: z.string().trim().max(120).optional().nullable(),
  show_packing_date: z.boolean().default(false),
  packing_date_size: z.coerce.number().int().min(6).max(18).default(8),
  show_label_border: z.boolean().default(true),

  is_recommended: z.boolean().default(false),
  is_first_choice: z.boolean().default(false),
  is_default: z.boolean().default(false),
  is_active: z.boolean().default(true),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const updateLabelTemplateSchema = createLabelTemplateSchema.partial();

export const labelTemplateIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const seedLabelTemplatesSchema = z.object({
  company_id: z.coerce.number().int().positive().optional(),
});

export const labelTemplateStatusSchema = z.object({
  is_active: z.boolean(),
});

export const getLabelTemplatesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  company_id: z.coerce.number().int().positive().optional(),
  companyId: z.coerce.number().int().positive().optional(),
  category: z.enum(LABEL_TEMPLATE_CATEGORIES).optional(),
  is_recommended: boolOpt,
  is_active: boolOpt,
  search: z.string().trim().optional(),
  sortBy: z.enum(LABEL_TEMPLATE_SORT_FIELDS).default('is_default'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
});
