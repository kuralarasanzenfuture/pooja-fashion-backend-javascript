import { z } from 'zod';
import { ATTENDANCE_STATUSES, ATTENDANCE_SORT_FIELDS } from './employeeAttendance.types.js';
import {
  positiveIdSchema,
  optionalPositiveIdSchema,
  nullableTrimmedString,
  requiredDateOnlySchema,
  optionalDateOnlySchema,
  optionalTimeSchema,
  optionalTimestampSchema,
  stripEmptyQueryValues,
  basePaginationQuerySchema,
  toBool,
} from '../shared/employeeManagement.validation.js';
import { combineDateAndTimeInZone } from '../shared/employeeManagement.utils.js';

export const attendanceIdParamSchema = z.object({
  id: positiveIdSchema,
});

const attendanceStatusEnum = z.enum(ATTENDANCE_STATUSES);

const optionalMinutesSchema = z.coerce
  .number({ invalid_type_error: 'Minutes must be a non-negative integer' })
  .int('Minutes must be an integer')
  .min(0, 'Minutes cannot be negative');

const validateCheckInOutOrder = (data, ctx) => {
  const rawIn = data.first_check_in !== undefined ? data.first_check_in : data.check_in_time;
  const rawOut = data.last_check_out !== undefined ? data.last_check_out : data.check_out_time;

  if (rawIn && rawOut && data.first_check_in && data.last_check_out) {
    const inIso = combineDateAndTimeInZone(data.attendance_date, data.first_check_in);
    const outIso = combineDateAndTimeInZone(data.attendance_date, data.last_check_out);
    if (inIso && outIso && new Date(outIso).getTime() < new Date(inIso).getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['last_check_out'],
        message: 'last_check_out cannot be earlier than first_check_in',
      });
    }
  }
};

const baseCreateAttendanceSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: optionalPositiveIdSchema,
  employee_id: positiveIdSchema,
  attendance_date: requiredDateOnlySchema,
  shift_id: optionalPositiveIdSchema,
  attendance_status: attendanceStatusEnum.optional(),
  first_check_in: optionalTimestampSchema.optional(),
  last_check_out: optionalTimestampSchema.optional(),
  check_in_time: optionalTimeSchema.optional(),
  check_out_time: optionalTimeSchema.optional(),
  deduct_break: z.preprocess(toBool, z.boolean()).optional().default(true),
  total_work_minutes: optionalMinutesSchema.optional(),
  overtime_minutes: optionalMinutesSchema.optional(),
  late_minutes: optionalMinutesSchema.optional(),
  early_departure_minutes: optionalMinutesSchema.optional(),
  remarks: nullableTrimmedString(500),
  upsert: z.preprocess(toBool, z.boolean()).optional().default(false),
});

export const createAttendanceSchema =
  baseCreateAttendanceSchema.superRefine(validateCheckInOutOrder);

export const updateAttendanceSchema = z
  .object({
    branch_id: positiveIdSchema.optional(),
    shift_id: optionalPositiveIdSchema,
    attendance_status: attendanceStatusEnum.optional(),
    first_check_in: optionalTimestampSchema.optional(),
    last_check_out: optionalTimestampSchema.optional(),
    check_in_time: optionalTimeSchema.optional(),
    check_out_time: optionalTimeSchema.optional(),
    deduct_break: z.preprocess(toBool, z.boolean()).optional(),
    recalculate: z.preprocess(toBool, z.boolean()).optional().default(true),
    total_work_minutes: optionalMinutesSchema.optional(),
    overtime_minutes: optionalMinutesSchema.optional(),
    late_minutes: optionalMinutesSchema.optional(),
    early_departure_minutes: optionalMinutesSchema.optional(),
    remarks: nullableTrimmedString(500),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided for update',
  });

export const manualLeaveHolidaySchema = z
  .object({
    company_id: positiveIdSchema.optional(),
    companyId: positiveIdSchema.optional(),
    branch_id: optionalPositiveIdSchema,
    employee_id: optionalPositiveIdSchema,
    employee_ids: z.array(positiveIdSchema).min(1).max(200).optional(),
    attendance_date: optionalDateOnlySchema,
    from_date: optionalDateOnlySchema,
    to_date: optionalDateOnlySchema,
    attendance_status: z.enum(['leave', 'holiday', 'week_off', 'absent']),
    remarks: nullableTrimmedString(500),
  })
  .superRefine((data, ctx) => {
    if (
      !data.employee_id &&
      (!data.employee_ids || data.employee_ids.length === 0) &&
      !data.branch_id
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['employee_id'],
        message: 'Provide employee_id, employee_ids, or branch_id',
      });
    }
    if (!data.attendance_date && !(data.from_date && data.to_date)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['attendance_date'],
        message: 'Provide attendance_date or both from_date and to_date',
      });
    }
    if (data.from_date && data.to_date && data.to_date < data.from_date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['to_date'],
        message: 'to_date must be greater than or equal to from_date',
      });
    }
  });

export const bulkAttendanceSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  upsert: z.preprocess(toBool, z.boolean()).optional().default(true),
  records: z
    .array(
      baseCreateAttendanceSchema
        .omit({
          company_id: true,
          companyId: true,
          upsert: true,
        })
        .superRefine(validateCheckInOutOrder)
    )
    .min(1, 'At least one attendance record is required')
    .max(200, 'Maximum 200 records allowed per bulk request'),
});

export const getAttendanceQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  basePaginationQuerySchema
    .extend({
      employee_id: positiveIdSchema.optional(),
      branch_id: positiveIdSchema.optional(),
      shift_id: positiveIdSchema.optional(),
      attendance_status: attendanceStatusEnum.optional(),
      attendance_date: optionalDateOnlySchema,
      from_date: optionalDateOnlySchema,
      to_date: optionalDateOnlySchema,
      sortBy: z.enum(Object.values(ATTENDANCE_SORT_FIELDS)).optional(),
      sort_by: z.enum(Object.values(ATTENDANCE_SORT_FIELDS)).optional(),
    })
    .refine((q) => !q.from_date || !q.to_date || q.to_date >= q.from_date, {
      message: 'to_date must be greater than or equal to from_date',
      path: ['to_date'],
    })
);

export const dailyAttendanceQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  z.object({
    company_id: positiveIdSchema.optional(),
    companyId: positiveIdSchema.optional(),
    branch_id: positiveIdSchema.optional(),
    attendance_date: optionalDateOnlySchema,
  })
);

export const dailyQueuesQuerySchema = z.preprocess(
  stripEmptyQueryValues,
  z.object({
    company_id: positiveIdSchema.optional(),
    companyId: positiveIdSchema.optional(),
    branch_id: positiveIdSchema.optional(),
    department_id: positiveIdSchema.optional(),
    attendance_date: optionalDateOnlySchema,
    search: z.string().trim().max(150).optional(),
  })
);

const manualOnlySourceSchema = z
  .preprocess(
    (val) => (typeof val === 'string' ? val.trim().toLowerCase() : val),
    z.literal('manual', {
      errorMap: () => ({ message: 'attendance_source must be manual only' }),
    })
  )
  .optional()
  .default('manual');

export const manualCheckInSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: optionalPositiveIdSchema,
  employee_id: positiveIdSchema,
  attendance_date: requiredDateOnlySchema,
  shift_id: optionalPositiveIdSchema,
  check_in_time: optionalTimeSchema,
  attendance_source: manualOnlySourceSchema,
  deduct_break: z.preprocess(toBool, z.boolean()).optional().default(true),
  remarks: nullableTrimmedString(500),
});

export const manualCheckOutSchema = z.object({
  company_id: positiveIdSchema.optional(),
  companyId: positiveIdSchema.optional(),
  branch_id: optionalPositiveIdSchema,
  employee_id: positiveIdSchema,
  attendance_date: requiredDateOnlySchema,
  shift_id: optionalPositiveIdSchema,
  check_out_time: optionalTimeSchema,
  attendance_source: manualOnlySourceSchema,
  deduct_break: z.preprocess(toBool, z.boolean()).optional().default(true),
  remarks: nullableTrimmedString(500),
});
