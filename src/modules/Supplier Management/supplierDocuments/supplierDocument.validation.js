import { z } from 'zod';
import {
  SUPPLIER_DOCUMENT_TYPES,
  SUPPLIER_DOCUMENT_SORT_FIELDS,
} from './supplierDocument.types.js';
import {
  positiveIdSchema,
  nullableTrimmedString,
  optionalDateStringSchema,
} from '../shared/supplierManagement.validation.js';

const docTypeEnum = z.enum(Object.values(SUPPLIER_DOCUMENT_TYPES));

const normalizeDocumentType = (v) =>
  typeof v === 'string' ? v.trim().toLowerCase() : v;

export const supplierDocumentIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const createSupplierDocumentSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  supplier_id: positiveIdSchema,
  document_type: z.preprocess(normalizeDocumentType, docTypeEnum),
  document_number: nullableTrimmedString(100),
  file_name: z.string().trim().min(1, 'file_name is required').max(255),
  file_key: z.string().trim().min(1, 'file_key is required').max(500),
  file_url: nullableTrimmedString(1000),
  mime_type: nullableTrimmedString(100),
  file_size: z.coerce
    .number()
    .int('file_size must be an integer')
    .min(0, 'file_size cannot be negative')
    .optional()
    .nullable(),
  expiry_date: optionalDateStringSchema,
});

export const updateSupplierDocumentSchema = z
  .object({
    document_type: z.preprocess(normalizeDocumentType, docTypeEnum).optional(),
    document_number: nullableTrimmedString(100),
    file_name: z.string().trim().min(1).max(255).optional(),
    file_key: z.string().trim().min(1).max(500).optional(),
    file_url: nullableTrimmedString(1000),
    mime_type: nullableTrimmedString(100),
    file_size: z.coerce.number().int().min(0).optional().nullable(),
    expiry_date: optionalDateStringSchema,
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

const sortFieldEnum = z.enum(Object.values(SUPPLIER_DOCUMENT_SORT_FIELDS));

export const getSupplierDocumentsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  supplier_id: positiveIdSchema.optional(),
  document_type: z.preprocess(normalizeDocumentType, docTypeEnum).optional(),
  expiring_within_days: z.coerce.number().int().min(0).max(3650).optional(),
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(SUPPLIER_DOCUMENT_SORT_FIELDS.UPLOADED_AT),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

