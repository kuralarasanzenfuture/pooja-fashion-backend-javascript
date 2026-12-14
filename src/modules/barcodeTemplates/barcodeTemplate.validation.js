import { z } from 'zod';
import {
  BARCODE_TEMPLATE_SYMBOLOGIES,
  BARCODE_TEMPLATE_SORT_FIELDS,
} from './barcodeTemplate.types.js';

const boolOpt = z.preprocess(
  (v) => (v === 'true' || v === true || v === 1 || v === '1' ? true : v === 'false' || v === false || v === 0 || v === '0' ? false : undefined),
  z.boolean().optional()
);

const hexColor = z
  .string()
  .trim()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex code (e.g. #0f172a)');

export const createBarcodeTemplateSchema = z.object({
  company_id: z.coerce.number().int().positive().optional(),
  template_code: z.string().trim().min(2).max(40).optional(),
  template_name: z.string().trim().min(2, 'Template name is required').max(120),
  barcode_type: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => BARCODE_TEMPLATE_SYMBOLOGIES.includes(v), 'Invalid barcode symbology')
    .default('INTERNAL'),
  prefix: z.string().trim().max(20).default('890'),
  code_length: z.coerce.number().int().min(6).max(64).default(13),
  padding_char: z.string().max(4).default('0'),
  separator: z.string().max(6).default(''),
  include_check_digit: z.boolean().default(true),
  bar_width_px: z.coerce.number().min(1).max(5).default(2),
  bar_height_px: z.coerce.number().int().min(14).max(120).default(36),
  font_size_px: z.coerce.number().int().min(6).max(24).default(11),
  quiet_zone_px: z.coerce.number().int().min(0).max(30).default(8),
  show_human_readable: z.boolean().default(true),
  text_align: z.enum(['left', 'center', 'right']).default('center'),
  foreground_color: hexColor.default('#0f172a'),
  background_color: hexColor.default('#ffffff'),
  description: z.string().trim().max(1000).optional().nullable(),
  is_default: z.boolean().default(false),
  is_active: z.boolean().default(true),
});

export const updateBarcodeTemplateSchema = createBarcodeTemplateSchema.partial();

export const barcodeTemplateIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const seedBarcodeTemplatesSchema = z.object({
  company_id: z.coerce.number().int().positive().optional(),
});

export const barcodeTemplateStatusSchema = z.object({
  is_active: z.boolean(),
});

export const getBarcodeTemplatesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  company_id: z.coerce.number().int().positive().optional(),
  companyId: z.coerce.number().int().positive().optional(),
  barcode_type: z.string().trim().toUpperCase().optional(),
  is_active: boolOpt,
  search: z.string().trim().optional(),
  sortBy: z.enum(BARCODE_TEMPLATE_SORT_FIELDS).default('is_default'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
});
