import { z } from 'zod';
import { CUSTOMER_DOCUMENT_SORT_FIELDS } from './customerDocument.types.js';
import {
  positiveIdSchema,
  nullableTrimmedString,
} from '../shared/customerManagement.validation.js';

export const customerDocumentIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const createCustomerDocumentSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  customer_id: positiveIdSchema,
  document_type: z
    .string()
    .trim()
    .min(1, 'document_type is required')
    .max(50, 'document_type cannot exceed 50 characters')
    .transform((v) => v.toUpperCase()),
  document_number: nullableTrimmedString(100),
  file_name: z.string().trim().min(1, 'file_name is required').max(255),
  file_key: z.string().trim().min(1, 'file_key is required'),
  file_url: nullableTrimmedString(1000),
  mime_type: nullableTrimmedString(100),
  file_size: z.coerce
    .number()
    .int('file_size must be an integer')
    .min(0, 'file_size cannot be negative')
    .optional()
    .nullable(),
  remarks: nullableTrimmedString(2000),
});

export const updateCustomerDocumentSchema = z
  .object({
    document_type: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .transform((v) => v.toUpperCase())
      .optional(),
    document_number: nullableTrimmedString(100),
    file_name: z.string().trim().min(1).max(255).optional(),
    file_key: z.string().trim().min(1).optional(),
    file_url: nullableTrimmedString(1000),
    mime_type: nullableTrimmedString(100),
    file_size: z.coerce.number().int().min(0).optional().nullable(),
    remarks: nullableTrimmedString(2000),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

const sortFieldEnum = z.enum(Object.values(CUSTOMER_DOCUMENT_SORT_FIELDS));

export const getCustomerDocumentsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  customer_id: positiveIdSchema.optional(),
  document_type: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .optional(),
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(CUSTOMER_DOCUMENT_SORT_FIELDS.UPLOADED_AT),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

