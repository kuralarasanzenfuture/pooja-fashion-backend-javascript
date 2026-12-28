import { z } from 'zod';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  toBool,
  toOptionalBool,
  stripEmptyQueryValues,
  basePaginationQuerySchema,
} from '../../employeeManagement/shared/employeeManagement.validation.js';
import { normalizePermissionCode } from './permission.utils.js';

export {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  toBool,
  toOptionalBool,
  stripEmptyQueryValues,
  basePaginationQuerySchema,
};

export const idParamSchema = z.object({
  id: positiveIdSchema,
});

export const moduleIdParamSchema = z.object({
  moduleId: positiveIdSchema,
});

export const roleIdParamSchema = z.object({
  roleId: positiveIdSchema,
});

export const userIdParamSchema = z.object({
  userId: positiveIdSchema,
});

export const roleActionParamSchema = z.object({
  roleId: positiveIdSchema,
  actionId: positiveIdSchema,
});

export const userActionParamSchema = z.object({
  userId: positiveIdSchema,
  actionId: positiveIdSchema,
});

export const PERMISSION_CODE_REGEX = /^[A-Z0-9][A-Z0-9_-]*$/;

export const requiredUpperCodeSchema = (label = 'Code', maxLen = 100) =>
  z.preprocess(
    (val) => (typeof val === 'string' ? normalizePermissionCode(val) : val),
    z
      .string({ required_error: `${label} is required` })
      .min(1, `${label} is required`)
      .max(maxLen, `${label} must be at most ${maxLen} characters`)
      .regex(PERMISSION_CODE_REGEX, `${label} must be uppercase alphanumeric with underscores or hyphens`)
  );

export const optionalUpperCodeSchema = (label = 'Code', maxLen = 100) =>
  z.preprocess(
    (val) => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      return normalizePermissionCode(String(val));
    },
    z
      .string()
      .min(1, `${label} cannot be empty`)
      .max(maxLen, `${label} must be at most ${maxLen} characters`)
      .regex(PERMISSION_CODE_REGEX, `${label} must be uppercase alphanumeric with underscores or hyphens`)
      .optional()
  );

export const requiredBoolSchema = z.preprocess(
  toBool,
  z.boolean({
    required_error: 'is_allowed is required',
    invalid_type_error: 'is_allowed must be a boolean',
  })
);

export const nullableBoolSchema = z.preprocess(
  (val) => {
    if (val === null || val === undefined || val === '') return null;
    return toBool(val);
  },
  z.boolean({ invalid_type_error: 'is_allowed must be a boolean or null' }).nullable()
);
