import { z } from 'zod';
import { BARCODE_TYPES } from '../product-master/productBarcodes/productBarcode.types.js';

const optNullNum = (numSchema) =>
  z.preprocess(
    (v) => (v === undefined ? undefined : v === null || v === '' ? null : Number(v)),
    numSchema.nullable().optional()
  );

export const getBarcodeSettingsQuerySchema = z.object({
  company_id: z.coerce.number().int().positive().optional(),
  companyId: z.coerce.number().int().positive().optional(),
});

export const upsertBarcodeSettingsSchema = z.object({
  company_id: z.coerce.number().int().positive().optional(),
  enable_barcode_module: z.boolean().optional(),
  auto_generate_on_variant_create: z.boolean().optional(),
  allow_duplicate_barcode: z.boolean().optional(),
  enforce_single_primary_barcode: z.boolean().optional(),
  default_barcode_type: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => BARCODE_TYPES.includes(v), 'Invalid barcode type')
    .optional(),
  barcode_prefix: z.string().trim().max(20).optional(),
  code_length: z.coerce.number().int().min(6).max(64).optional(),
  default_barcode_template_id: optNullNum(z.number().int().positive()),
  default_label_template_id: optNullNum(z.number().int().positive()),
  default_preset_id: z.string().trim().max(60).optional(),
  default_print_target: z.enum(['sheet', 'roll']).optional(),
  printer_dpi: z.coerce
    .number()
    .int()
    .refine((v) => [150, 203, 300, 600].includes(v), 'Printer DPI must be 150, 203, 300, or 600')
    .optional(),
  default_price_group: z.enum(['RETAIL', 'WHOLESALE', 'MRP', 'MIN_SELLING', 'NONE']).optional(),
  custom_business_name: z.string().trim().max(120).optional().nullable(),
  default_qty_per_variant: z.coerce.number().int().min(1).max(5000).optional(),
  pos_scan_sound_enabled: z.boolean().optional(),
  pos_auto_focus_scanner: z.boolean().optional(),
  pos_scan_enter_submit: z.boolean().optional(),
  show_price_on_label: z.boolean().optional(),
  show_variation_on_label: z.boolean().optional(),
  show_sku_on_label: z.boolean().optional(),
  show_qr_on_label: z.boolean().optional(),
  default_printer_id: optNullNum(z.number().int().positive()),
  local_print_service_url: z.string().trim().max(255).optional(),
  prefer_direct_print: z.boolean().optional(),
  print_density: z.coerce.number().int().min(1).max(15).optional(),
  default_command_language: z
    .enum(['AUTO', 'TSPL', 'ZPL', 'ESCPOS', 'GDI_A4', 'RAW'])
    .optional(),
});

export const resetBarcodeSettingsSchema = z.object({
  company_id: z.coerce.number().int().positive().optional(),
});
