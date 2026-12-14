import { z } from 'zod';
import {
  PRINT_JOB_STATUSES,
  PRINT_TARGETS,
  PRINT_JOB_SORT_FIELDS,
} from './barcodePrintJob.types.js';

const printJobItemSchema = z.object({
  product_id: z.coerce.number().int().positive().optional().nullable(),
  variant_id: z.coerce.number().int().positive().optional().nullable(),
  product_name_snapshot: z.string().trim().min(1).max(200),
  variant_name_snapshot: z.string().trim().max(200).optional().nullable(),
  sku_snapshot: z.string().trim().max(100).optional().nullable(),
  barcode_snapshot: z.string().trim().max(120).optional().nullable(),
  barcode_type_snapshot: z.string().trim().max(30).default('INTERNAL'),
  quantity: z.coerce.number().int().min(1).max(10000),
  price_group: z.string().trim().max(20).default('RETAIL'),
  unit_price_snapshot: z.coerce.number().nonnegative().optional().nullable(),
  mrp_snapshot: z.coerce.number().nonnegative().optional().nullable(),
  wholesale_price_snapshot: z.coerce.number().nonnegative().optional().nullable(),
  min_selling_price_snapshot: z.coerce.number().nonnegative().optional().nullable(),
  packing_date: z.string().trim().max(30).optional().nullable(),
  image_url_snapshot: z.string().optional().nullable(),
});

export const createPrintJobSchema = z.object({
  company_id: z.coerce.number().int().positive().optional(),
  branch_id: z.coerce.number().int().positive().optional().nullable(),
  label_template_id: z.coerce.number().int().positive().optional().nullable(),
  preset_id: z.string().trim().max(60).default('roll_50x25'),
  template_name: z.string().trim().max(140).default('50 × 25 mm — Barcode + price'),
  print_target: z.enum(PRINT_TARGETS).default('sheet'),
  paper_size_label: z.string().trim().max(80).optional().nullable(),
  total_sheets: z.coerce.number().int().min(1).max(5000).default(1),
  price_group: z.string().trim().max(20).default('RETAIL'),
  business_name_snapshot: z.string().trim().max(160).optional().nullable(),
  config_snapshot: z.record(z.string(), z.unknown()).optional().default({}),
  status: z.enum(PRINT_JOB_STATUSES).default('completed'),
  notes: z.string().trim().max(1000).optional().nullable(),
  items: z.array(printJobItemSchema).min(1, 'At least one label item is required'),
});

export const printJobIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export const updatePrintJobStatusSchema = z.object({
  status: z.enum(PRINT_JOB_STATUSES),
});

export const getPrintJobsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  company_id: z.coerce.number().int().positive().optional(),
  companyId: z.coerce.number().int().positive().optional(),
  print_target: z.enum(PRINT_TARGETS).optional(),
  status: z.enum(PRINT_JOB_STATUSES).optional(),
  from_date: z.string().trim().optional(),
  to_date: z.string().trim().optional(),
  search: z.string().trim().optional(),
  sortBy: z.enum(PRINT_JOB_SORT_FIELDS).default('printed_at'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
});
