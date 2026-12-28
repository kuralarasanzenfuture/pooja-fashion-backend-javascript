import { z } from 'zod';

export const userStatusEnum = z.enum(['active', 'inactive', 'blocked', 'locked']);

const FORBIDDEN_UPDATE_FIELDS = [
  'id',
  'company_id',
  'employee_id',
  'status',
  'username',
  'password',
  'password_hash',
  'is_email_verified',
  'is_phone_verified',
  'email_verified_at',
  'phone_verified_at',
  'failed_login_attempts',
  'locked_until',
  'last_login_at',
  'last_login_ip',
  'password_changed_at',
  'must_change_password',
  'token_version',
  'two_factor_enabled_at',
  'created_by',
  'updated_by',
  'created_at',
  'updated_at',
];

const FORBIDDEN_CREATE_FIELDS = [
  'id',
  'password_hash',
  'is_email_verified',
  'is_phone_verified',
  'email_verified_at',
  'phone_verified_at',
  'failed_login_attempts',
  'locked_until',
  'last_login_at',
  'last_login_ip',
  'password_changed_at',
  'must_change_password',
  'token_version',
  'two_factor_enabled_at',
  'created_by',
  'updated_by',
  'created_at',
  'updated_at',
];

const isValidProfileImagePath = (val) => {
  if (!val) return true;
  if (/^\/(uploads|images)\//i.test(val)) return true;
  try {
    const parsed = new URL(val);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const optionalProfileImageUrl = z.preprocess(
  (val) => (val === '' || val === 'null' ? null : val),
  z
    .string()
    .trim()
    .max(500, 'Profile image URL cannot exceed 500 characters')
    .refine(isValidProfileImagePath, 'Profile image URL must be a valid URL or upload path')
    .nullable()
    .optional()
);

/**
 * Schema for creating a new user (POST /api/users)
 */
export const createUserSchema = z
  .object({
    company_id: z.coerce
      .number()
      .int()
      .positive('Company ID must be a positive integer')
      .nullable()
      .optional(),
    branch_id: z.coerce
      .number()
      .int()
      .positive('Branch ID must be a positive integer')
      .nullable()
      .optional(),
    employee_id: z.coerce
      .number()
      .int()
      .positive('Employee ID must be a positive integer')
      .nullable()
      .optional(),
    role_id: z.coerce
      .number()
      .int()
      .positive('Role ID must be a positive integer')
      .nullable()
      .optional(),
    status: userStatusEnum.default('active').optional(),
    two_factor_enabled: z.boolean().default(false).optional(),
    username: z
      .string({ required_error: 'Username is required' })
      .trim()
      .min(3, 'Username must be at least 3 characters')
      .max(100, 'Username cannot exceed 100 characters')
      .regex(
        /^[a-zA-Z0-9_.-]+$/,
        'Username can only contain letters, numbers, dots, hyphens, and underscores'
      ),
    email: z
      .string()
      .trim()
      .email('Invalid email address')
      .max(150, 'Email cannot exceed 150 characters')
      .nullable()
      .optional()
      .or(z.literal(''))
      .transform((val) => (val === '' ? null : val?.toLowerCase() || null)),
    phone: z
      .string()
      .trim()
      .max(20, 'Phone cannot exceed 20 characters')
      .nullable()
      .optional()
      .or(z.literal(''))
      .transform((val) => (val === '' ? null : val || null)),
    password: z
      .string({ required_error: 'Password is required' })
      .min(8, 'Password must be at least 8 characters long')
      .max(100, 'Password cannot exceed 100 characters')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
      .regex(
        /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/,
        'Password must contain at least one number or special character'
      ),
    profile_image_url: optionalProfileImageUrl,
    profile_image_key: z.string().trim().max(500).nullable().optional(),
    profile_image_name: z.string().trim().max(255).nullable().optional(),
    profile_image_mime_type: z.string().trim().max(100).nullable().optional(),
    profile_image_size: z.coerce.number().int().nonnegative().nullable().optional(),
  })
  .passthrough()
  .superRefine((data, ctx) => {
    // Explicitly reject forbidden system-controlled fields in create body
    for (const field of FORBIDDEN_CREATE_FIELDS) {
      if (data[field] !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${field} is a system-controlled field and cannot be set directly`,
          path: [field],
        });
      }
    }
  });

/**
 * Schema for Admin updating a user (PATCH /api/users/:id)
 * Strictly disallows modifying company_id, branch_id, employee_id, role_id, status, etc.
 */
export const updateUserSchema = z
  .object({
    role_id: z.coerce.number().int().positive().nullable().optional(),
    branch_id: z.coerce.number().int().positive().nullable().optional(),
    two_factor_enabled: z.boolean().optional(),
    email: z
      .string()
      .trim()
      .email('Invalid email address')
      .max(150, 'Email cannot exceed 150 characters')
      .nullable()
      .optional()
      .or(z.literal(''))
      .transform((val) => (val === '' ? null : val?.toLowerCase() || null)),
    phone: z
      .string()
      .trim()
      .max(20, 'Phone cannot exceed 20 characters')
      .nullable()
      .optional()
      .or(z.literal(''))
      .transform((val) => (val === '' ? null : val || null)),
    profile_image_url: optionalProfileImageUrl,
    profile_image_key: z.string().trim().max(500).nullable().optional(),
    profile_image_name: z.string().trim().max(255).nullable().optional(),
    profile_image_mime_type: z.string().trim().max(100).nullable().optional(),
    profile_image_size: z.coerce.number().int().nonnegative().nullable().optional(),
  })
  .passthrough()
  .superRefine((data, ctx) => {
    // Return specific informative error messages for immutable / security fields
    if (data.company_id !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'company_id cannot be modified after user creation',
        path: ['company_id'],
      });
    }
    if (data.branch_id !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'branch_id cannot be modified after user creation',
        path: ['branch_id'],
      });
    }
    if (data.employee_id !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'employee_id cannot be modified after user creation',
        path: ['employee_id'],
      });
    }
// role_id update is permitted for non-system roles and validated in userService
    if (data.status !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'status cannot be modified through generic update; use dedicated status endpoints',
        path: ['status'],
      });
    }
    if (data.username !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'username cannot be modified through generic update',
        path: ['username'],
      });
    }
    if (data.password !== undefined || data.password_hash !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'password cannot be modified through generic update; use dedicated password endpoints',
        path: ['password'],
      });
    }

    for (const field of FORBIDDEN_UPDATE_FIELDS) {
      if (
        !['company_id', 'branch_id', 'employee_id', 'role_id', 'status', 'username', 'password', 'password_hash'].includes(field) &&
        data[field] !== undefined
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${field} is a protected field and cannot be updated`,
          path: [field],
        });
      }
    }
  });

/**
 * Schema for User updating their own profile (PATCH /api/users/me)
 */
export const updateMyProfileSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email('Invalid email address')
      .max(150, 'Email cannot exceed 150 characters')
      .nullable()
      .optional()
      .or(z.literal(''))
      .transform((val) => (val === '' ? null : val?.toLowerCase() || null)),
    phone: z
      .string()
      .trim()
      .max(20, 'Phone cannot exceed 20 characters')
      .nullable()
      .optional()
      .or(z.literal(''))
      .transform((val) => (val === '' ? null : val || null)),
    profile_image_url: optionalProfileImageUrl,
    profile_image_key: z.string().trim().max(500).nullable().optional(),
    profile_image_name: z.string().trim().max(255).nullable().optional(),
    profile_image_mime_type: z.string().trim().max(100).nullable().optional(),
    profile_image_size: z.coerce.number().int().nonnegative().nullable().optional(),
  })
  .passthrough()
  .superRefine((data, ctx) => {
    for (const field of FORBIDDEN_UPDATE_FIELDS) {
      if (data[field] !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${field} cannot be modified through profile update`,
          path: [field],
        });
      }
    }
  });

/**
 * Schema for changing own password (PATCH /api/users/me/password)
 */
const strongPasswordRule = (label = 'Password') =>
  z
    .string({ required_error: `${label} is required` })
    .min(8, `${label} must be at least 8 characters long`)
    .max(100, `${label} cannot exceed 100 characters`)
    .regex(/[A-Z]/, `${label} must contain at least one uppercase letter`)
    .regex(/[a-z]/, `${label} must contain at least one lowercase letter`)
    .regex(
      /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/,
      `${label} must contain at least one number or special character`
    );

export const changePasswordSchema = z.object({
  current_password: z.string({ required_error: 'Current password is required' }).min(1, 'Current password cannot be empty'),
  new_password: strongPasswordRule('New password'),
});

/**
 * Schema for changing or admin-resetting user password (PATCH /api/users/:id/password)
 * current_password is optional for administrative resets on another account.
 */
export const resetUserPasswordSchema = z
  .object({
    current_password: z.string().optional().nullable(),
    currentPassword: z.string().optional().nullable(),
    new_password: strongPasswordRule('New password').optional(),
    newPassword: strongPasswordRule('New password').optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.new_password && !data.newPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'New password is required',
        path: ['new_password'],
      });
    }
  });

/**
 * Schema for updating user status via dedicated status endpoint
 */
export const updateUserStatusSchema = z.object({
  status: userStatusEnum,
  lock_minutes: z.coerce.number().int().positive().optional(),
});

export const userIdParamSchema = z.object({
  id: z.coerce.number().int().positive('User ID must be a positive integer'),
});

export const getUsersQuerySchema = z.object({
  page: z.preprocess((val) => (val === '' || val === null ? undefined : val), z.coerce.number().int().min(1).default(1)),
  limit: z.preprocess((val) => (val === '' || val === null ? undefined : val), z.coerce.number().int().min(1).max(100).default(10)),
  company_id: z.preprocess((val) => (val === '' || val === null ? undefined : val), z.coerce.number().int().positive().optional()),
  branch_id: z.preprocess((val) => (val === '' || val === null ? undefined : val), z.coerce.number().int().positive().optional()),
  role_id: z.preprocess((val) => (val === '' || val === null ? undefined : val), z.coerce.number().int().positive().optional()),
  status: z.preprocess((val) => (val === '' || val === null ? undefined : val), userStatusEnum.optional()),
  search: z.preprocess((val) => (val === '' || val === null ? undefined : val), z.string().trim().optional()),
  sortBy: z.preprocess((val) => (val === '' || val === null ? undefined : val), z.enum([
    'id',
    'username',
    'email',
    'phone',
    'status',
    'company_id',
    'branch_id',
    'role_id',
    'created_at',
    'last_login_at',
  ]).default('id')),
  sortOrder: z.preprocess((val) => (val === '' || val === null ? undefined : val), z.enum(['asc', 'desc', 'ASC', 'DESC']).default('asc')),
});

export default {
  createUserSchema,
  updateUserSchema,
  updateMyProfileSchema,
  changePasswordSchema,
  resetUserPasswordSchema,
  updateUserStatusSchema,
  userIdParamSchema,
  getUsersQuerySchema,
};
