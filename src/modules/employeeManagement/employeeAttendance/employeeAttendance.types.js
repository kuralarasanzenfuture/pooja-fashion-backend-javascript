export const ATTENDANCE_STATUSES = Object.freeze([
  'present',
  'absent',
  'late',
  'half_day',
  'leave',
  'holiday',
  'week_off',
]);

export const ATTENDANCE_NON_WORKING_STATUSES = Object.freeze([
  'absent',
  'leave',
  'holiday',
  'week_off',
]);

export const ATTENDANCE_SORT_FIELDS = Object.freeze({
  ID: 'id',
  EMPLOYEE_ID: 'employee_id',
  BRANCH_ID: 'branch_id',
  SHIFT_ID: 'shift_id',
  ATTENDANCE_DATE: 'attendance_date',
  ATTENDANCE_STATUS: 'attendance_status',
  TOTAL_WORK_MINUTES: 'total_work_minutes',
  OVERTIME_MINUTES: 'overtime_minutes',
  LATE_MINUTES: 'late_minutes',
  EARLY_DEPARTURE_MINUTES: 'early_departure_minutes',
  CREATED_AT: 'created_at',
});
