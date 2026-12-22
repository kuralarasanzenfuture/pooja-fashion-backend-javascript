import { z } from 'zod';
import {
  ATTENDANCE_EVENTS,
  ATTENDANCE_SOURCES,
  ATTENDANCE_LOG_SORT_FIELDS,
} from './employeeAttendanceLog.types.js';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  optionalDateOnlySchema,
  optionalTimestampSchema,
  optionalLatitudeSchema,
  optionalLongitudeSchema,
  stripEmptyQueryValues,
  basePaginationQuerySchema,
  toBool,
} from '../shared/employeeManagement.validation.js';

export const attendanceLogIdParamSchema = z.object({
  id: positiveIdSchema,
});

const attendanceEventSchema = z.preprocess(
  (val) => (typeof val === 'string' ? val.trim().toLowerCase() : val),
  z.enum(ATTENDANCE_EVENTS, {
    errorMap: () => ({
      message: `attendance_event must be one of: ${ATTENDANCE_EVENTS.join(', ')}`,
    }),
  })
);

const attendanceSourceSchema = z.preprocess(
  (val) => (typeof val === 'string' ? val.trim().toLowerCase() : val),
  z.enum(ATTENDANCE_SOURCES, {
    errorMap: () => ({
      message: `attendance_source must be one of: ${ATTENDANCE_SOURCES.join(', ')}`,
    }),
  })
);

export const createAttendanceLogSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: optionalPositiveIdSchema,
  employee_id: positiveIdSchema,
  attendance_event: attendanceEventSchema,
  event_time: optionalTimestampSchema.optional(),
  attendance_source: attendanceSourceSchema.optional().default('manual'),
  device_name: nullableTrimmedString(100),
  device_identifier: nullableTrimmedString(150),
  external_event_id: nullableTrimmedString(150),
  latitude: optionalLatitudeSchema,
  longitude: optionalLongitudeSchema,
  remarks: nullableTrimmedString(1000),
  deduct_break: z.preprocess(toBool, z.boolean()).optional().default(true),
  sync_daily_attendance: z.preprocess(toBool, z.boolean()).optional().default(true),
});

export const bulkAttendanceLogSyncSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  skip_duplicates: z.preprocess(toBool, z.boolean()).optional().default(true),
  logs: z
    .array(
      createAttendanceLogSchema.omit({
        company_id: true,
        companyId: true,
      })
    )
    .min(1, 'At least one attendance log is required')
    .max(500, 'Maximum 500 punch logs allowed per sync request'),
});

export const getAttendanceLogsQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema
    .extend({
      employee_id: positiveIdSchema.optional(),
      branch_id: positiveIdSchema.optional(),
      attendance_event: attendanceEventSchema.optional(),
      attendance_source: attendanceSourceSchema.optional(),
      device_identifier: z.string().trim().max(150).optional(),
      from_date: optionalDateOnlySchema,
      to_date: optionalDateOnlySchema,
      sortBy: z.enum(Object.values(ATTENDANCE_LOG_SORT_FIELDS)).optional(),
      sort_by: z.enum(Object.values(ATTENDANCE_LOG_SORT_FIELDS)).optional(),
    })
    .refine(
      (q) => !q.from_date || !q.to_date || q.to_date >= q.from_date,
      {
        message: 'to_date must be greater than or equal to from_date',
        path: ['to_date'],
      }
    )
);
