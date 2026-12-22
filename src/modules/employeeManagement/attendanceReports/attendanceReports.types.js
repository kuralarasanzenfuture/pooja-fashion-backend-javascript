export const DEFAULT_REPORT_TIMEZONE = 'Asia/Kolkata';

export const ATTENDANCE_REPORT_STATUSES = Object.freeze([
  'present',
  'absent',
  'late',
  'half_day',
  'leave',
  'holiday',
  'week_off',
]);

export const ATTENDANCE_REPORT_SOURCES = Object.freeze([
  'manual',
  'biometric',
  'rfid',
  'mobile',
  'import',
]);

export const LATE_OVERTIME_EXCEPTION_TYPES = Object.freeze([
  'all',
  'late',
  'overtime',
  'early_departure',
]);

export const EMPLOYEE_SUMMARY_SORT_FIELDS = Object.freeze({
  EMPLOYEE_CODE: 'employee_code',
  EMPLOYEE_NAME: 'employee_name',
  PRESENT_DAYS: 'present_days',
  LATE_DAYS: 'late_days',
  ABSENT_DAYS: 'absent_days',
  WORK_MINUTES: 'total_work_minutes',
  OVERTIME_MINUTES: 'overtime_minutes',
  LATE_MINUTES: 'late_minutes',
});

export const DAILY_REGISTER_SORT_FIELDS = Object.freeze({
  ATTENDANCE_DATE: 'attendance_date',
  EMPLOYEE_NAME: 'employee_name',
  ATTENDANCE_STATUS: 'attendance_status',
  WORK_MINUTES: 'total_work_minutes',
  LATE_MINUTES: 'late_minutes',
  OVERTIME_MINUTES: 'overtime_minutes',
});
