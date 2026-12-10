import { z } from 'zod';
import {
  SUPPLIER_TYPES,
  SUPPLIER_STATUSES,
  SUPPLIER_GST_TYPES,
  OPENING_BALANCE_TYPES,
  SUPPLIER_SORT_FIELDS,
} from './supplier.types.js';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  optionalEmailSchema,
  optionalGstinSchema,
  optionalPanSchema,
  optionalIfscSchema,
  toBool,
  toOptionalBool,
} from '../shared/supplierManagement.validation.js';

export const supplierIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const supplierCodeParamSchema = z.object({
  supplierCode: z.string().trim().min(1, 'Supplier code is required').max(50),
});

const inlineAddressSchema = z.object({
  address_type: z.enum(['office', 'billing', 'warehouse', 'both']).default('office'),
  address_name: nullableTrimmedString(100),
  contact_person: nullableTrimmedString(150),
  phone: nullableTrimmedString(20),
  address_line1: z.string().trim().min(1, 'address_line1 is required').max(255),
  address_line2: nullableTrimmedString(255),
  city: nullableTrimmedString(100),
  district: nullableTrimmedString(100),
  state: nullableTrimmedString(100),
  state_code: nullableTrimmedString(10),
  postal_code: nullableTrimmedString(15),
  country: z.string().trim().min(1).max(100).default('India'),
  is_default_billing: z.preprocess(toBool, z.boolean()).default(false),
  is_default_shipping: z.preprocess(toBool, z.boolean()).default(false),
  is_active: z.preprocess(toBool, z.boolean()).default(true),
});

const inlineContactSchema = z.object({
  contact_name: z.string().trim().min(1, 'contact_name is required').max(150),
  designation: nullableTrimmedString(100),
  phone: nullableTrimmedString(20),
  alternate_phone: nullableTrimmedString(20),
  email: optionalEmailSchema,
  is_primary: z.preprocess(toBool, z.boolean()).default(false),
  is_active: z.preprocess(toBool, z.boolean()).default(true),
});

const inlineBankAccountSchema = z.object({
  bank_name: z.string().trim().min(1, 'bank_name is required').max(150),
  branch_name: nullableTrimmedString(150),
  account_holder_name: z.string().trim().min(1, 'account_holder_name is required').max(150),
  account_number: z.string().trim().min(1, 'account_number is required').max(50),
  account_type: z.enum(['current', 'savings', 'other']).default('current'),
  ifsc_code: optionalIfscSchema,
  upi_id: nullableTrimmedString(150),
  is_primary: z.preprocess(toBool, z.boolean()).default(false),
  is_active: z.preprocess(toBool, z.boolean()).default(true),
});

export const createSupplierSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: optionalPositiveIdSchema.default(null),
  supplier_group_id: optionalPositiveIdSchema.default(null),
  supplier_code: z
    .string()
    .trim()
    .min(1)
    .max(50)
    .regex(/^[A-Za-z0-9_-]+$/, 'Supplier code may contain letters, numbers, hyphens, and underscores only')
    .transform((v) => v.toUpperCase())
    .optional(),
  supplier_type: z.enum(Object.values(SUPPLIER_TYPES)).default(SUPPLIER_TYPES.BUSINESS),
  supplier_name: z.string().trim().min(1, 'supplier_name is required').max(200),
  display_name: nullableTrimmedString(200),
  contact_person: nullableTrimmedString(150),
  phone: nullableTrimmedString(20),
  alternate_phone: nullableTrimmedString(20),
  email: optionalEmailSchema,
  website: nullableTrimmedString(255),
  gst_registration_type: z
    .enum(Object.values(SUPPLIER_GST_TYPES))
    .default(SUPPLIER_GST_TYPES.UNREGISTERED),
  gstin: optionalGstinSchema,
  pan_number: optionalPanSchema,
  credit_limit: z.coerce.number().min(0, 'Credit limit cannot be negative').optional(),
  credit_days: z.coerce
    .number()
    .int('Credit days must be an integer')
    .min(0, 'Credit days cannot be negative')
    .optional(),
  opening_balance: z.coerce.number().min(0, 'Opening balance cannot be negative').default(0),
  opening_balance_type: z
    .enum(Object.values(OPENING_BALANCE_TYPES))
    .default(OPENING_BALANCE_TYPES.PAYABLE),
  notes: nullableTrimmedString(5000),
  status: z.enum(Object.values(SUPPLIER_STATUSES)).default(SUPPLIER_STATUSES.ACTIVE),
  addresses: z.array(inlineAddressSchema).optional(),
  contacts: z.array(inlineContactSchema).optional(),
  bank_accounts: z.array(inlineBankAccountSchema).optional(),
});

export const updateSupplierSchema = z
  .object({
    supplier_group_id: optionalPositiveIdSchema,
    supplier_code: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .regex(/^[A-Za-z0-9_-]+$/, 'Supplier code may contain letters, numbers, hyphens, and underscores only')
      .transform((v) => v.toUpperCase())
      .optional(),
    supplier_type: z.enum(Object.values(SUPPLIER_TYPES)).optional(),
    supplier_name: z.string().trim().min(1, 'supplier_name cannot be blank').max(200).optional(),
    display_name: nullableTrimmedString(200),
    contact_person: nullableTrimmedString(150),
    phone: nullableTrimmedString(20),
    alternate_phone: nullableTrimmedString(20),
    email: optionalEmailSchema,
    website: nullableTrimmedString(255),
    gst_registration_type: z.enum(Object.values(SUPPLIER_GST_TYPES)).optional(),
    gstin: optionalGstinSchema,
    pan_number: optionalPanSchema,
    credit_limit: z.coerce.number().min(0).optional(),
    credit_days: z.coerce.number().int().min(0).optional(),
    notes: nullableTrimmedString(5000),
    status: z.enum(Object.values(SUPPLIER_STATUSES)).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const updateSupplierStatusSchema = z.object({
  status: z.enum(Object.values(SUPPLIER_STATUSES), {
    required_error: 'status is required',
  }),
});

const sortFieldEnum = z.enum(Object.values(SUPPLIER_SORT_FIELDS));

export const getSuppliersQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  supplier_group_id: positiveIdSchema.optional(),
  supplier_type: z.enum(Object.values(SUPPLIER_TYPES)).optional(),
  gst_registration_type: z.enum(Object.values(SUPPLIER_GST_TYPES)).optional(),
  status: z.enum(Object.values(SUPPLIER_STATUSES)).optional(),
  has_outstanding: z.preprocess(toOptionalBool, z.boolean().optional()).optional(),
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(SUPPLIER_SORT_FIELDS.SUPPLIER_NAME),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('asc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

export const getAllSuppliersQuerySchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  supplier_group_id: positiveIdSchema.optional(),
  supplier_type: z.enum(Object.values(SUPPLIER_TYPES)).optional(),
  status: z.enum(Object.values(SUPPLIER_STATUSES)).optional(),
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(SUPPLIER_SORT_FIELDS.SUPPLIER_NAME),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('asc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

export const getSupplierStatsQuerySchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
});

export const checkSupplierCodeQuerySchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  supplier_code: z.string().trim().min(1, 'supplier_code is required').max(50),
  exclude_id: positiveIdSchema.optional(),
  excludeId: positiveIdSchema.optional(),
});

