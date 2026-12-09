import { z } from 'zod';
import {
  CUSTOMER_TYPES,
  CUSTOMER_STATUSES,
  GST_REGISTRATION_TYPES,
  CUSTOMER_SORT_FIELDS,
} from './customer.types.js';
import { GSTIN_REGEX, PAN_REGEX } from '../shared/customerManagement.utils.js';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  optionalDateStringSchema,
  toBool,
  toOptionalBool,
} from '../shared/customerManagement.validation.js';

export const customerIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const customerCodeParamSchema = z.object({
  customerCode: z.string().trim().min(1, 'Customer code is required').max(50),
});

const optionalEmailSchema = z
  .string()
  .trim()
  .max(150)
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return val.toLowerCase();
  })
  .refine((val) => !val || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val), {
    message: 'Invalid email format',
  });

const optionalGstinSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return val.toUpperCase();
  })
  .refine((val) => !val || GSTIN_REGEX.test(val), {
    message: 'Invalid GSTIN format (expected 15-character Indian GSTIN, e.g. 33ABCDE1234F1Z5)',
  });

const optionalPanSchema = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => {
    if (val === undefined) return undefined;
    if (val === null || val === '') return null;
    return val.toUpperCase();
  })
  .refine((val) => !val || PAN_REGEX.test(val), {
    message: 'Invalid PAN format (expected 10-character PAN, e.g. ABCDE1234F)',
  });

const inlineAddressSchema = z.object({
  address_type: z.enum(['billing', 'shipping', 'both']).default('both'),
  address_name: nullableTrimmedString(100),
  contact_person: nullableTrimmedString(150),
  phone: nullableTrimmedString(20),
  address_line1: z.string().trim().min(1, 'address_line1 is required').max(255),
  address_line2: nullableTrimmedString(255),
  landmark: nullableTrimmedString(150),
  city: z.string().trim().min(1, 'city is required').max(100),
  district: nullableTrimmedString(100),
  state: z.string().trim().min(1, 'state is required').max(100),
  state_code: nullableTrimmedString(2),
  postal_code: nullableTrimmedString(10),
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

export const createCustomerSchema = z
  .object({
    company_id: positiveIdSchema.optional(),
    companyId: positiveIdSchema.optional(),
    customer_group_id: optionalPositiveIdSchema.default(null),
    customer_code: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .regex(/^[A-Za-z0-9_-]+$/, 'Customer code may contain letters, numbers, hyphens, and underscores only')
      .transform((v) => v.toUpperCase())
      .optional(),
    customer_type: z
      .enum(Object.values(CUSTOMER_TYPES))
      .default(CUSTOMER_TYPES.INDIVIDUAL),
    first_name: nullableTrimmedString(100),
    last_name: nullableTrimmedString(100),
    business_name: nullableTrimmedString(200),
    display_name: nullableTrimmedString(200),
    phone: nullableTrimmedString(20),
    alternate_phone: nullableTrimmedString(20),
    email: optionalEmailSchema,
    gender: nullableTrimmedString(20),
    date_of_birth: optionalDateStringSchema,
    anniversary_date: optionalDateStringSchema,
    gst_registration_type: z
      .enum(Object.values(GST_REGISTRATION_TYPES))
      .default(GST_REGISTRATION_TYPES.UNREGISTERED),
    gstin: optionalGstinSchema,
    pan_number: optionalPanSchema,
    credit_limit: z.coerce.number().min(0, 'Credit limit cannot be negative').optional(),
    credit_days: z.coerce
      .number()
      .int('Credit days must be an integer')
      .min(0, 'Credit days cannot be negative')
      .optional(),
    notes: nullableTrimmedString(5000),
    status: z.enum(Object.values(CUSTOMER_STATUSES)).default(CUSTOMER_STATUSES.ACTIVE),
    addresses: z.array(inlineAddressSchema).optional(),
    contacts: z.array(inlineContactSchema).optional(),
  })
  .refine(
    (data) =>
      Boolean(
        (data.display_name && data.display_name.trim()) ||
          (data.business_name && data.business_name.trim()) ||
          (data.first_name && data.first_name.trim())
      ),
    {
      message: 'Either display_name, business_name, or first_name must be provided',
      path: ['display_name'],
    }
  );

export const updateCustomerSchema = z
  .object({
    customer_group_id: optionalPositiveIdSchema,
    customer_code: z
      .string()
      .trim()
      .min(1)
      .max(50)
      .regex(/^[A-Za-z0-9_-]+$/, 'Customer code may contain letters, numbers, hyphens, and underscores only')
      .transform((v) => v.toUpperCase())
      .optional(),
    customer_type: z.enum(Object.values(CUSTOMER_TYPES)).optional(),
    first_name: nullableTrimmedString(100),
    last_name: nullableTrimmedString(100),
    business_name: nullableTrimmedString(200),
    display_name: z.string().trim().min(1, 'display_name cannot be blank').max(200).optional(),
    phone: nullableTrimmedString(20),
    alternate_phone: nullableTrimmedString(20),
    email: optionalEmailSchema,
    gender: nullableTrimmedString(20),
    date_of_birth: optionalDateStringSchema,
    anniversary_date: optionalDateStringSchema,
    gst_registration_type: z.enum(Object.values(GST_REGISTRATION_TYPES)).optional(),
    gstin: optionalGstinSchema,
    pan_number: optionalPanSchema,
    credit_limit: z.coerce.number().min(0).optional(),
    credit_days: z.coerce.number().int().min(0).optional(),
    notes: nullableTrimmedString(5000),
    status: z.enum(Object.values(CUSTOMER_STATUSES)).optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const updateCustomerStatusSchema = z.object({
  status: z.enum(Object.values(CUSTOMER_STATUSES), {
    required_error: 'status is required',
  }),
});

const sortFieldEnum = z.enum(Object.values(CUSTOMER_SORT_FIELDS));

export const getCustomersQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  customer_group_id: positiveIdSchema.optional(),
  customer_type: z.enum(Object.values(CUSTOMER_TYPES)).optional(),
  gst_registration_type: z.enum(Object.values(GST_REGISTRATION_TYPES)).optional(),
  status: z.enum(Object.values(CUSTOMER_STATUSES)).optional(),
  has_outstanding: z.preprocess(toOptionalBool, z.boolean().optional()).optional(),
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(CUSTOMER_SORT_FIELDS.DISPLAY_NAME),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('asc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

export const getAllCustomersQuerySchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  customer_group_id: positiveIdSchema.optional(),
  customer_type: z.enum(Object.values(CUSTOMER_TYPES)).optional(),
  status: z.enum(Object.values(CUSTOMER_STATUSES)).optional(),
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(CUSTOMER_SORT_FIELDS.DISPLAY_NAME),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('asc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

export const getCustomerStatsQuerySchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
});

export const checkCustomerCodeQuerySchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  customer_code: z.string().trim().min(1, 'customer_code is required').max(50),
  exclude_id: positiveIdSchema.optional(),
  excludeId: positiveIdSchema.optional(),
});

