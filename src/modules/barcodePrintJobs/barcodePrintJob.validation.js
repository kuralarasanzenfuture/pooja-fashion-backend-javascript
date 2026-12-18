import { z } from 'zod';
import {
  PRINT_JOB_STATUSES,
  PRINT_TARGETS,
  PRINT_CHANNELS,
  PRINT_JOB_SORT_FIELDS,
} from './barcodePrintJob.types.js';

const optNullNum = (numSchema) =>
  z.preprocess(
    (v) => (v === undefined ? undefined : v === null || v === '' ? null : Number(v)),
    numSchema.nullable().optional()
  );

const normalizeStatusInput = (v) =>
  typeof v === 'string' ? v.trim().toLowerCase() : v;

const printJobStatusField = z
  .preprocess(normalizeStatusInput, z.enum(PRINT_JOB_STATUSES));

const printJobItemSchema = z.object({
  product_id: optNullNum(z.number().int().positive()),
  variant_id: optNullNum(z.number().int().positive()),
  product_name_snapshot: z.string().trim().min(1).max(200),
  variant_name_snapshot: z.string().trim().max(200).optional().nullable(),
  sku_snapshot: z.string().trim().max(100).optional().nullable(),
  barcode_snapshot: z.string().trim().max(120).optional().nullable(),
  barcode_type_snapshot: z.string().trim().max(30).default('INTERNAL'),
  quantity: z.coerce.number().int().min(1).max(10000),
  price_group: z.string().trim().max(20).default('RETAIL'),
  unit_price_snapshot: optNullNum(z.number().nonnegative()),
  mrp_snapshot: optNullNum(z.number().nonnegative()),
  wholesale_price_snapshot: optNullNum(z.number().nonnegative()),
  min_selling_price_snapshot: optNullNum(z.number().nonnegative()),
  packing_date: z.string().trim().max(30).optional().nullable(),
  image_url_snapshot: z.string().optional().nullable(),
});

export const createPrintJobSchema = z.object({
  company_id: z.coerce.number().int().positive().optional(),
  branch_id: optNullNum(z.number().int().positive()),
  label_template_id: optNullNum(z.number().int().positive()),
  preset_id: z.string().trim().max(60).default('roll_50x25'),
  template_name: z.string().trim().max(140).default('50 × 25 mm — Barcode + price'),
  print_target: z.enum(PRINT_TARGETS).default('sheet'),
  paper_size_label: z.string().trim().max(80).optional().nullable(),
  total_sheets: z.coerce.number().int().min(1).max(5000).default(1),
  price_group: z.string().trim().max(20).default('RETAIL'),
  business_name_snapshot: z.string().trim().max(160).optional().nullable(),
  config_snapshot: z.record(z.string(), z.unknown()).optional().default({}),
  status: printJobStatusField.default('completed'),
  notes: z.string().trim().max(1000).optional().nullable(),
  external_job_id: z.string().trim().max(80).optional().nullable(),
  printer_id: optNullNum(z.number().int().positive()),
  printer_name: z.string().trim().max(180).optional().nullable(),
  printer_connection_type: z.string().trim().max(30).optional().nullable(),
  command_language: z.string().trim().max(30).optional().nullable(),
  print_channel: z.enum(PRINT_CHANNELS).default('browser'),
  label_width_mm: optNullNum(z.number().min(10).max(210)),
  label_height_mm: optNullNum(z.number().min(8).max(297)),
  submitted_labels: z.coerce.number().int().min(0).max(50000).optional(),
  completed_labels: optNullNum(z.number().int().min(0).max(50000)),
  failed_labels: z.coerce.number().int().min(0).max(50000).optional(),
  started_at: z.string().optional().nullable(),
  completed_at: z.string().optional().nullable(),
  error_message: z.string().trim().max(1000).optional().nullable(),
  spooler_meta: z.record(z.string(), z.unknown()).optional().default({}),
  items: z.array(printJobItemSchema).min(1, 'At least one label item is required'),
});

export const printJobIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const updatePrintJobStatusSchema = z.object({
  status: printJobStatusField,
  submitted_labels: z.coerce.number().int().min(0).max(50000).optional(),
  completed_labels: optNullNum(z.number().int().min(0).max(50000)),
  failed_labels: z.coerce.number().int().min(0).max(50000).optional(),
  completed_at: z.string().optional().nullable(),
  error_message: z.string().trim().max(1000).optional().nullable(),
  spooler_meta: z.record(z.string(), z.unknown()).optional(),
});

export const getPrintJobsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  company_id: z.coerce.number().int().positive().optional(),
  companyId: z.coerce.number().int().positive().optional(),
  print_target: z.enum(PRINT_TARGETS).optional(),
  status: printJobStatusField.optional(),
  from_date: z.string().trim().optional(),
  to_date: z.string().trim().optional(),
  search: z.string().trim().optional(),
  sortBy: z.enum(PRINT_JOB_SORT_FIELDS).default('printed_at'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
});
