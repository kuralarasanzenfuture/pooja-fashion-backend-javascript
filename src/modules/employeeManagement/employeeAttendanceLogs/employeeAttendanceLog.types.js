export const ATTENDANCE_EVENTS = Object.freeze([
  'check_in',
  'check_out',
  'break_start',
  'break_end',
]);

export const ATTENDANCE_SOURCES = Object.freeze([
  'manual',
  'biometric',
  'rfid',
  'mobile',
  'web',
]);

export const ATTENDANCE_LOG_SORT_FIELDS = Object.freeze({
  ID: 'id',
  EMPLOYEE_ID: 'employee_id',
  BRANCH_ID: 'branch_id',
  ATTENDANCE_EVENT: 'attendance_event',
  ATTENDANCE_SOURCE: 'attendance_source',
  EVENT_TIME: 'event_time',
  CREATED_AT: 'created_at',
});
