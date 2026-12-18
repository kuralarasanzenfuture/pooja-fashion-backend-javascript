import { z } from 'zod';
import {
  PRINTER_CONNECTION_TYPES,
  PRINTER_COMMAND_LANGUAGES,
  PRINTER_PAPER_MODES,
  PRINTER_ORIENTATIONS,
  PRINTER_DPI_VALUES,
  PRINTER_SORT_FIELDS,
} from './barcodePrinter.types.js';

const optNullNum = (numSchema) =>
  z.preprocess(
    (v) => (v === undefined ? undefined : v === null || v === '' ? null : Number(v)),
    numSchema.nullable().optional()
  );

export const printerIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const getPrintersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  company_id: z.coerce.number().int().positive().optional(),
  companyId: z.coerce.number().int().positive().optional(),
  connection_type: z.enum(PRINTER_CONNECTION_TYPES).optional(),
  command_language: z.enum(PRINTER_COMMAND_LANGUAGES).optional(),
  is_active: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => (v === undefined ? undefined : v === true || v === 'true'))
    .optional(),
  search: z.string().trim().optional(),
  sortBy: z.enum(PRINTER_SORT_FIELDS).default('is_default'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
});

const basePrinterFields = {
  company_id: z.coerce.number().int().positive().optional(),
  printer_code: z.string().trim().max(50).optional(),
  printer_name: z.string().trim().min(1).max(180),
  os_printer_name: z.string().trim().max(180).optional().nullable(),
  manufacturer: z.string().trim().max(100).optional().nullable(),
  model_name: z.string().trim().max(140).optional().nullable(),
  driver_name: z.string().trim().max(180).optional().nullable(),
  port_name: z.string().trim().max(120).optional().nullable(),
  connection_type: z.enum(PRINTER_CONNECTION_TYPES).default('USB'),
  ip_address: z.string().trim().max(64).optional().nullable(),
  port: optNullNum(z.number().int().min(1).max(65535)),
  command_language: z.enum(PRINTER_COMMAND_LANGUAGES).default('AUTO'),
  paper_mode: z.enum(PRINTER_PAPER_MODES).default('roll'),
  dpi: z.coerce
    .number()
    .int()
    .refine((v) => PRINTER_DPI_VALUES.includes(v), 'DPI must be 150, 203, 300, or 600')
    .default(203),
  default_width_mm: optNullNum(z.number().min(15).max(210)),
  default_height_mm: optNullNum(z.number().min(10).max(297)),
  default_gap_mm: optNullNum(z.number().min(0).max(15)),
  print_density: z.coerce.number().int().min(1).max(15).default(8),
  print_speed: z.coerce.number().int().min(1).max(12).default(4),
  orientation: z.enum(PRINTER_ORIENTATIONS).default('portrait'),
  is_default: z.boolean().default(false),
  is_active: z.boolean().default(true),
  supports_paper_status: z.boolean().default(false),
  capabilities_json: z.record(z.string(), z.unknown()).optional().default({}),
  last_status: z.string().trim().max(32).optional(),
  last_error_message: z.string().trim().max(500).optional().nullable(),
};

export const createPrinterSchema = z.object(basePrinterFields);

export const updatePrinterSchema = z.object({
  ...basePrinterFields,
  printer_name: z.string().trim().min(1).max(180).optional(),
  connection_type: z.enum(PRINTER_CONNECTION_TYPES).optional(),
  command_language: z.enum(PRINTER_COMMAND_LANGUAGES).optional(),
  paper_mode: z.enum(PRINTER_PAPER_MODES).optional(),
  dpi: z.coerce
    .number()
    .int()
    .refine((v) => PRINTER_DPI_VALUES.includes(v), 'DPI must be 150, 203, 300, or 600')
    .optional(),
});

export const syncDiscoveredPrintersSchema = z.object({
  company_id: z.coerce.number().int().positive().optional(),
  printers: z
    .array(
      z.object({
        printer_name: z.string().trim().min(1).max(180),
        os_printer_name: z.string().trim().max(180).optional().nullable(),
        manufacturer: z.string().trim().max(100).optional().nullable(),
        model_name: z.string().trim().max(140).optional().nullable(),
        driver_name: z.string().trim().max(180).optional().nullable(),
        port_name: z.string().trim().max(120).optional().nullable(),
        connection_type: z.enum(PRINTER_CONNECTION_TYPES).default('UNKNOWN'),
        ip_address: z.string().trim().max(64).optional().nullable(),
        port: optNullNum(z.number().int().min(1).max(65535)),
        command_language: z.enum(PRINTER_COMMAND_LANGUAGES).default('AUTO'),
        paper_mode: z.enum(PRINTER_PAPER_MODES).default('roll'),
        dpi: z.coerce.number().int().optional(),
        supports_paper_status: z.boolean().optional(),
        capabilities_json: z.record(z.string(), z.unknown()).optional().default({}),
        last_status: z.string().trim().max(32).optional(),
        last_error_message: z.string().trim().max(500).optional().nullable(),
      })
    )
    .max(100),
});

export const updatePrinterStatusSchema = z.object({
  last_status: z.string().trim().min(1).max(32),
  last_error_message: z.string().trim().max(500).optional().nullable(),
});
