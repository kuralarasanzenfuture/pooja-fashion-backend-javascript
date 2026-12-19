import { z } from 'zod';
import {
  EMERGENCY_RELATIONSHIPS,
  EMERGENCY_CONTACT_SORT_FIELDS,
} from './employeeEmergencyContact.types.js';
import {
  positiveIdSchema,
  nullableTrimmedString,
  stripEmptyQueryValues,
  toBool,
  basePaginationQuerySchema,
} from '../shared/employeeManagement.validation.js';

export const emergencyContactIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const createEmergencyContactSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  employee_id: positiveIdSchema,
  contact_name: z.string().trim().min(1, 'contact_name is required').max(150),
  relationship: z.enum(EMERGENCY_RELATIONSHIPS, {
    required_error: 'relationship is required',
  }),
  mobile: z.string().trim().min(5, 'mobile is required').max(20),
  alternate_mobile: nullableTrimmedString(20),
  is_primary: z.preprocess(toBool, z.boolean()).default(false),
});

export const updateEmergencyContactSchema = z
  .object({
    contact_name: z.string().trim().min(1).max(150).optional(),
    relationship: z.enum(EMERGENCY_RELATIONSHIPS).optional(),
    mobile: z.string().trim().min(5).max(20).optional(),
    alternate_mobile: nullableTrimmedString(20),
    is_primary: z.preprocess((v) => (v === undefined ? undefined : toBool(v)), z.boolean().optional()),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const getEmergencyContactsQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema.extend({
    employee_id: positiveIdSchema.optional(),
    relationship: z.enum(EMERGENCY_RELATIONSHIPS).optional(),
    is_primary: z.enum(['true', 'false']).optional(),
    sort_by: z
      .enum(Object.values(EMERGENCY_CONTACT_SORT_FIELDS))
      .default(EMERGENCY_CONTACT_SORT_FIELDS.ID),
    sortBy: z.enum(Object.values(EMERGENCY_CONTACT_SORT_FIELDS)).optional(),
  })
);
