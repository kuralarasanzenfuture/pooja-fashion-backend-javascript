import { z } from 'zod';
import {
  positiveIdSchema,
  optionalDateOnlySchema,
  stripEmptyQueryValues,
} from '../shared/employeeManagement.validation.js';
import { DEFAULT_EMPLOYEE_DASHBOARD_TIMEZONE } from './employeeDashboard.types.js';

const timezoneSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)*$/, 'Invalid IANA timezone format')
  .optional()
  .default(DEFAULT_EMPLOYEE_DASHBOARD_TIMEZONE);

const baseEmployeeDashboardQuery = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  branchId: positiveIdSchema.optional(),
  department_id: positiveIdSchema.optional(),
  departmentId: positiveIdSchema.optional(),
  from_date: optionalDateOnlySchema,
  to_date: optionalDateOnlySchema,
  as_of_date: optionalDateOnlySchema,
  timezone: timezoneSchema,
});

export const employeeDashboardOverviewQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  baseEmployeeDashboardQuery.extend({
    days: z.coerce.number().int().min(1).max(366).optional().default(30),
    limit: z.coerce.number().int().min(1).max(100).optional().default(10),
  })
);

export const employeeDashboardSummaryQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  baseEmployeeDashboardQuery
);

export const employeeDashboardListQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  baseEmployeeDashboardQuery.extend({
    days: z.coerce.number().int().min(1).max(366).optional().default(30),
    limit: z.coerce.number().int().min(1).max(100).optional().default(10),
  })
);
