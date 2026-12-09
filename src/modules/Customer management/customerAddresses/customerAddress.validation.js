import { z } from 'zod';
import { CUSTOMER_ADDRESS_TYPES, CUSTOMER_ADDRESS_SORT_FIELDS } from './customerAddress.types.js';
import {
  positiveIdSchema,
  nullableTrimmedString,
  toBool,
  toOptionalBool,
} from '../shared/customerManagement.validation.js';

export const customerAddressIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const createCustomerAddressSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  customer_id: positiveIdSchema,
  address_type: z
    .enum(Object.values(CUSTOMER_ADDRESS_TYPES))
    .default(CUSTOMER_ADDRESS_TYPES.BOTH),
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

export const updateCustomerAddressSchema = z
  .object({
    address_type: z.enum(Object.values(CUSTOMER_ADDRESS_TYPES)).optional(),
    address_name: nullableTrimmedString(100),
    contact_person: nullableTrimmedString(150),
    phone: nullableTrimmedString(20),
    address_line1: z.string().trim().min(1).max(255).optional(),
    address_line2: nullableTrimmedString(255),
    landmark: nullableTrimmedString(150),
    city: z.string().trim().min(1).max(100).optional(),
    district: nullableTrimmedString(100),
    state: z.string().trim().min(1).max(100).optional(),
    state_code: nullableTrimmedString(2),
    postal_code: nullableTrimmedString(10),
    country: z.string().trim().min(1).max(100).optional(),
    is_default_billing: z.preprocess(
      (v) => (v === undefined ? undefined : toBool(v)),
      z.boolean().optional()
    ),
    is_default_shipping: z.preprocess(
      (v) => (v === undefined ? undefined : toBool(v)),
      z.boolean().optional()
    ),
    is_active: z.preprocess(
      (v) => (v === undefined ? undefined : toBool(v)),
      z.boolean().optional()
    ),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const updateCustomerAddressStatusSchema = z.object({
  is_active: z.preprocess(toBool, z.boolean({ required_error: 'is_active is required' })),
});

const sortFieldEnum = z.enum(Object.values(CUSTOMER_ADDRESS_SORT_FIELDS));

export const getCustomerAddressesQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  customer_id: positiveIdSchema.optional(),
  address_type: z.enum(Object.values(CUSTOMER_ADDRESS_TYPES)).optional(),
  is_active: z.preprocess(toOptionalBool, z.boolean().optional()).optional(),
  search: z.string().trim().optional(),
  sort_by: sortFieldEnum.default(CUSTOMER_ADDRESS_SORT_FIELDS.ID),
  sortBy: sortFieldEnum.optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).default('desc'),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

