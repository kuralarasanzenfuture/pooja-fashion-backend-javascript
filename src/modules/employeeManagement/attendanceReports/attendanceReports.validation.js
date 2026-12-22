import { z } from 'zod';
import {
  positiveIdSchema,
  optionalDateOnlySchema,
  stripEmptyQueryValues,
} from '../shared/employeeManagement.validation.js';
import {
  ATTENDANCE_REPORT_SOURCES,
  ATTENDANCE_REPORT_STATUSES,
  DEFAULT_REPORT_TIMEZONE,
  LATE_OVERTIME_EXCEPTION_TYPES,
} from './attendanceReports.types.js';

const timezoneSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)*$/, 'Invalid IANA timezone format')
  .optional()
  .default(DEFAULT_REPORT_TIMEZONE);

const baseReportQuery = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: positiveIdSchema.optional(),
  branchId: positiveIdSchema.optional(),
  department_id: positiveIdSchema.optional(),
  departmentId: positiveIdSchema.optional(),
  designation_id: positiveIdSchema.optional(),
  designationId: positiveIdSchema.optional(),
  shift_id: positiveIdSchema.optional(),
  shiftId: positiveIdSchema.optional(),
  employee_id: positiveIdSchema.optional(),
  employeeId: positiveIdSchema.optional(),
  employment_status: z.enum(['active', 'inactive', 'resigned', 'terminated', 'retired']).optional(),
  from_date: optionalDateOnlySchema,
  to_date: optionalDateOnlySchema,
  as_of_date: optionalDateOnlySchema,
  timezone: timezoneSchema,
  search: z.string().trim().max(150).optional(),
});

const paginatedReportQuery = baseReportQuery.extend({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(1000).default(25),
  sort_by: z.string().trim().optional(),
  sortBy: z.string().trim().optional(),
  sort_order: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
  sortOrder: z.enum(['asc', 'desc', 'ASC', 'DESC']).optional(),
});

export const reportSummaryQuerySchema = z.preprocess(stripEmptyQueryValues, baseReportQuery);

export const employeeSummaryReportQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  paginatedReportQuery
);

export const dailyRegisterReportQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  paginatedReportQuery.extend({
    attendance_status: z.enum(ATTENDANCE_REPORT_STATUSES).optional(),
    attendance_source: z.enum(ATTENDANCE_REPORT_SOURCES).optional(),
  })
);

export const lateOvertimeReportQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  paginatedReportQuery.extend({
    exception_type: z.enum(LATE_OVERTIME_EXCEPTION_TYPES).optional().default('all'),
  })
);

export const departmentBranchReportQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  baseReportQuery
);

export const monthlySheetReportQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  baseReportQuery.extend({
    year: z.coerce.number().int().min(2000).max(2100).optional(),
    month: z.coerce.number().int().min(1).max(12).optional(),
  })
);

export const punchExceptionsReportQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  paginatedReportQuery.extend({
    attendance_source: z.enum(ATTENDANCE_REPORT_SOURCES).optional(),
  })
);
