import { z } from 'zod';
import {
  EMPLOYEE_GENDERS,
  EMPLOYMENT_TYPES,
  EMPLOYMENT_STATUSES,
  EMPLOYEE_SORT_FIELDS,
} from './employee.types.js';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  optionalEmailSchema,
  optionalDateOnlySchema,
  requiredDateOnlySchema,
  optionalIfscSchema,
  stripEmptyQueryValues,
  toBool,
  basePaginationQuerySchema,
} from '../shared/employeeManagement.validation.js';
import { EMERGENCY_RELATIONSHIPS } from '../employeeEmergencyContacts/employeeEmergencyContact.types.js';
import { EMPLOYEE_BANK_ACCOUNT_TYPES } from '../employeeBankAccounts/employeeBankAccount.types.js';

export const employeeIdParamSchema = z.object({
  id: positiveIdSchema,
});

export const employeeCodeParamSchema = z.object({
  companyId: positiveIdSchema.optional(),
  employeeCode: z.string().trim().min(1, 'employee_code is required').max(50),
});

const inlineBranchAssignmentSchema = z
  .object({
    branch_id: positiveIdSchema,
    is_primary: z.preprocess(toBool, z.boolean()).default(false),
    effective_from: requiredDateOnlySchema,
    effective_to: optionalDateOnlySchema,
    assignment_status: z.enum(['active', 'inactive']).default('active'),
  })
  .refine(
    (item) => !item.effective_to || item.effective_to >= item.effective_from,
    { message: 'effective_to must be on or after effective_from', path: ['effective_to'] }
  );

const inlineEmergencyContactSchema = z.object({
  contact_name: z.string().trim().min(1, 'contact_name is required').max(150),
  relationship: z.enum(EMERGENCY_RELATIONSHIPS),
  mobile: z.string().trim().min(5, 'Emergency contact mobile is required').max(20),
  alternate_mobile: nullableTrimmedString(20),
  is_primary: z.preprocess(toBool, z.boolean()).default(false),
});

const inlineBankAccountSchema = z.object({
  bank_name: z.string().trim().min(1, 'bank_name is required').max(150),
  branch_name: nullableTrimmedString(150),
  account_holder_name: z.string().trim().min(1, 'account_holder_name is required').max(150),
  account_number: z.string().trim().min(4, 'account_number must be at least 4 characters').max(50),
  account_type: z.enum(EMPLOYEE_BANK_ACCOUNT_TYPES).default('salary'),
  ifsc_code: optionalIfscSchema,
  is_primary: z.preprocess(toBool, z.boolean()).default(false),
  is_active: z.preprocess(toBool, z.boolean()).default(true),
});

export const createEmployeeSchema = z
  .object({
    company_id: positiveIdSchema.optional(),
    companyId: positiveIdSchema.optional(),
    user_id: optionalPositiveIdSchema,
    employee_code: z.string().trim().min(1).max(50).optional(),

    first_name: z.string().trim().min(1, 'first_name is required').max(100),
    middle_name: nullableTrimmedString(100),
    last_name: nullableTrimmedString(100),

    email: optionalEmailSchema,
    mobile: z.string().trim().min(5, 'mobile is required').max(20),
    alternate_mobile: nullableTrimmedString(20),
    gender: z.enum(EMPLOYEE_GENDERS).nullable().optional(),
    date_of_birth: optionalDateOnlySchema,
    blood_group: nullableTrimmedString(5),

    current_address_line1: nullableTrimmedString(255),
    current_address_line2: nullableTrimmedString(255),
    current_area: nullableTrimmedString(100),
    current_city: nullableTrimmedString(100),
    current_district: nullableTrimmedString(100),
    current_state: nullableTrimmedString(100),
    current_country: nullableTrimmedString(100),
    current_postal_code: nullableTrimmedString(20),

    permanent_address_line1: nullableTrimmedString(255),
    permanent_address_line2: nullableTrimmedString(255),
    permanent_area: nullableTrimmedString(100),
    permanent_city: nullableTrimmedString(100),
    permanent_district: nullableTrimmedString(100),
    permanent_state: nullableTrimmedString(100),
    permanent_country: nullableTrimmedString(100),
    permanent_postal_code: nullableTrimmedString(20),
    permanent_address_same_as_current: z.preprocess(toBool, z.boolean()).default(false),

    joining_date: requiredDateOnlySchema,
    confirmation_date: optionalDateOnlySchema,
    leaving_date: optionalDateOnlySchema,

    department_id: optionalPositiveIdSchema,
    designation_id: optionalPositiveIdSchema,
    employment_type: z.enum(EMPLOYMENT_TYPES).default('permanent'),
    employment_status: z.enum(EMPLOYMENT_STATUSES).default('active'),
    reporting_manager_id: optionalPositiveIdSchema,

    profile_image_url: nullableTrimmedString(500),
    profile_image_key: nullableTrimmedString(500),
    notes: nullableTrimmedString(2000),

    branch_assignments: z.array(inlineBranchAssignmentSchema).optional(),
    emergency_contacts: z.array(inlineEmergencyContactSchema).optional(),
    bank_accounts: z.array(inlineBankAccountSchema).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.leaving_date && data.leaving_date < data.joining_date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'leaving_date cannot be earlier than joining_date',
        path: ['leaving_date'],
      });
    }
    if (data.branch_assignments) {
      const primaryBranches = data.branch_assignments.filter(
        (b) => b.is_primary && b.assignment_status === 'active'
      );
      if (primaryBranches.length > 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'At most one active branch assignment can be marked as primary',
          path: ['branch_assignments'],
        });
      }
    }
    if (data.emergency_contacts) {
      const primaryContacts = data.emergency_contacts.filter((c) => c.is_primary);
      if (primaryContacts.length > 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'At most one emergency contact can be marked as primary',
          path: ['emergency_contacts'],
        });
      }
    }
    if (data.bank_accounts) {
      const primaryBanks = data.bank_accounts.filter((b) => b.is_primary && b.is_active !== false);
      if (primaryBanks.length > 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'At most one active bank account can be marked as primary',
          path: ['bank_accounts'],
        });
      }
    }
  });

export const updateEmployeeSchema = z
  .object({
    user_id: optionalPositiveIdSchema,
    employee_code: z.string().trim().min(1).max(50).optional(),

    first_name: z.string().trim().min(1).max(100).optional(),
    middle_name: nullableTrimmedString(100),
    last_name: nullableTrimmedString(100),

    email: optionalEmailSchema,
    mobile: z.string().trim().min(5).max(20).optional(),
    alternate_mobile: nullableTrimmedString(20),
    gender: z.enum(EMPLOYEE_GENDERS).nullable().optional(),
    date_of_birth: optionalDateOnlySchema,
    blood_group: nullableTrimmedString(5),

    current_address_line1: nullableTrimmedString(255),
    current_address_line2: nullableTrimmedString(255),
    current_area: nullableTrimmedString(100),
    current_city: nullableTrimmedString(100),
    current_district: nullableTrimmedString(100),
    current_state: nullableTrimmedString(100),
    current_country: nullableTrimmedString(100),
    current_postal_code: nullableTrimmedString(20),

    permanent_address_line1: nullableTrimmedString(255),
    permanent_address_line2: nullableTrimmedString(255),
    permanent_area: nullableTrimmedString(100),
    permanent_city: nullableTrimmedString(100),
    permanent_district: nullableTrimmedString(100),
    permanent_state: nullableTrimmedString(100),
    permanent_country: nullableTrimmedString(100),
    permanent_postal_code: nullableTrimmedString(20),
    permanent_address_same_as_current: z.preprocess(
      (v) => (v === undefined ? undefined : toBool(v)),
      z.boolean().optional()
    ),

    joining_date: optionalDateOnlySchema,
    confirmation_date: optionalDateOnlySchema,
    leaving_date: optionalDateOnlySchema,

    department_id: optionalPositiveIdSchema,
    designation_id: optionalPositiveIdSchema,
    employment_type: z.enum(EMPLOYMENT_TYPES).optional(),
    employment_status: z.enum(EMPLOYMENT_STATUSES).optional(),
    reporting_manager_id: optionalPositiveIdSchema,

    profile_image_url: nullableTrimmedString(500),
    profile_image_key: nullableTrimmedString(500),
    notes: nullableTrimmedString(2000),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const updateEmployeeStatusSchema = z.object({
  employment_status: z.enum(EMPLOYMENT_STATUSES, {
    required_error: 'employment_status is required',
  }),
  leaving_date: optionalDateOnlySchema,
  confirmation_date: optionalDateOnlySchema,
});

export const getEmployeesQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema.extend({
    branch_id: positiveIdSchema.optional(),
    department_id: positiveIdSchema.optional(),
    designation_id: positiveIdSchema.optional(),
    reporting_manager_id: positiveIdSchema.optional(),
    employment_type: z.enum(EMPLOYMENT_TYPES).optional(),
    employment_status: z.enum(EMPLOYMENT_STATUSES).optional(),
    sort_by: z.enum(Object.values(EMPLOYEE_SORT_FIELDS)).default(EMPLOYEE_SORT_FIELDS.ID),
    sortBy: z.enum(Object.values(EMPLOYEE_SORT_FIELDS)).optional(),
  })
);

export const checkEmployeeCodeQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  z.object({
    company_id: positiveIdSchema.optional(),
    companyId: positiveIdSchema.optional(),
    employee_code: z.string().trim().min(1, 'employee_code is required').max(50),
    exclude_id: positiveIdSchema.optional(),
    excludeId: positiveIdSchema.optional(),
  })
);
