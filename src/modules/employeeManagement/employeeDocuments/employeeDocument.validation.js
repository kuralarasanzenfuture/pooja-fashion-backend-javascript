import { z } from 'zod';
import {
  DOCUMENT_VERIFICATION_STATUSES,
  EMPLOYEE_DOCUMENT_SORT_FIELDS,
} from './employeeDocument.types.js';
import {
  positiveIdSchema,
  nullableTrimmedString,
  optionalDateOnlySchema,
  stripEmptyQueryValues,
  basePaginationQuerySchema,
} from '../shared/employeeManagement.validation.js';

export const employeeDocumentIdParamSchema = z.object({
  id: positiveIdSchema,
});

const documentTypeSchema = z.preprocess(
  (val) => (typeof val === 'string' ? val.trim().toLowerCase() : val),
  z
    .string({ required_error: 'document_type is required' })
    .min(2, 'document_type is required')
    .max(50)
    .regex(/^[a-z][a-z0-9_]*$/, 'document_type must be lowercase letters, numbers, or underscores')
);

export const createEmployeeDocumentSchema = z
  .object({
    company_id: positiveIdSchema.optional(),
    companyId: positiveIdSchema.optional(),
    employee_id: positiveIdSchema,
    document_type: documentTypeSchema,
    document_number: nullableTrimmedString(100),
    file_name: z.string().trim().min(1, 'file_name is required').max(255),
    file_url: nullableTrimmedString(500),
    file_key: nullableTrimmedString(500),
    mime_type: nullableTrimmedString(100),
    file_size_bytes: z.coerce.number().int().min(0).nullable().optional(),
    issue_date: optionalDateOnlySchema,
    expiry_date: optionalDateOnlySchema,
    remarks: nullableTrimmedString(2000),
  })
  .refine(
    (data) => !data.issue_date || !data.expiry_date || data.expiry_date >= data.issue_date,
    { message: 'expiry_date cannot be earlier than issue_date', path: ['expiry_date'] }
  );

export const updateEmployeeDocumentSchema = z
  .object({
    document_type: documentTypeSchema.optional(),
    document_number: nullableTrimmedString(100),
    file_name: z.string().trim().min(1).max(255).optional(),
    file_url: nullableTrimmedString(500),
    file_key: nullableTrimmedString(500),
    mime_type: nullableTrimmedString(100),
    file_size_bytes: z.coerce.number().int().min(0).nullable().optional(),
    issue_date: optionalDateOnlySchema,
    expiry_date: optionalDateOnlySchema,
    remarks: nullableTrimmedString(2000),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const verifyEmployeeDocumentSchema = z.object({
  verification_status: z.enum(DOCUMENT_VERIFICATION_STATUSES, {
    required_error: 'verification_status is required',
  }),
  remarks: nullableTrimmedString(2000),
});

export const getEmployeeDocumentsQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema.extend({
    employee_id: positiveIdSchema.optional(),
    document_type: z.string().trim().toLowerCase().max(50).optional(),
    verification_status: z.enum(DOCUMENT_VERIFICATION_STATUSES).optional(),
    expired_only: z.enum(['true', 'false']).optional(),
    reveal: z.enum(['true', 'false']).optional(),
    sort_by: z
      .enum(Object.values(EMPLOYEE_DOCUMENT_SORT_FIELDS))
      .default(EMPLOYEE_DOCUMENT_SORT_FIELDS.ID),
    sortBy: z.enum(Object.values(EMPLOYEE_DOCUMENT_SORT_FIELDS)).optional(),
  })
);
