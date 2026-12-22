import {
  toNumber,
  toIsoString,
  formatDateOnly,
  formatTimeShort,
  getLocalDateAndMinutes,
  ATTENDANCE_DEFAULT_TIMEZONE,
} from '../shared/employeeManagement.utils.js';

export const toAttendanceDTO = (row) => {
  if (!row) return null;

  const firstCheckInIso = toIsoString(row.first_check_in);
  const lastCheckOutIso = toIsoString(row.last_check_out);
  const checkInLocal = firstCheckInIso
    ? getLocalDateAndMinutes(firstCheckInIso, ATTENDANCE_DEFAULT_TIMEZONE)
    : null;
  const checkOutLocal = lastCheckOutIso
    ? getLocalDateAndMinutes(lastCheckOutIso, ATTENDANCE_DEFAULT_TIMEZONE)
    : null;

  return {
    id: toNumber(row.id),
    company_id: toNumber(row.company_id),
    branch_id: toNumber(row.branch_id),
    branch_code: row.branch_code ?? undefined,
    branch_name: row.branch_name ?? undefined,
    employee_id: toNumber(row.employee_id),
    employee_code: row.employee_code ?? undefined,
    employee_name: row.employee_name ?? undefined,
    attendance_date: formatDateOnly(row.attendance_date),
    shift_id: row.shift_id !== null && row.shift_id !== undefined ? toNumber(row.shift_id) : null,
    shift_code: row.shift_code ?? null,
    shift_name: row.shift_name ?? null,
    shift_start_time: formatTimeShort(row.shift_start_time),
    shift_end_time: formatTimeShort(row.shift_end_time),
    attendance_status: row.attendance_status,
    first_check_in: firstCheckInIso,
    last_check_out: lastCheckOutIso,
    check_in_time: checkInLocal ? checkInLocal.hhmm : null,
    check_out_time: checkOutLocal ? checkOutLocal.hhmm : null,
    total_work_minutes: Number(row.total_work_minutes ?? 0),
    overtime_minutes: Number(row.overtime_minutes ?? 0),
    late_minutes: Number(row.late_minutes ?? 0),
    early_departure_minutes: Number(row.early_departure_minutes ?? 0),
    remarks: row.remarks ?? null,
    marked_by: row.marked_by !== null && row.marked_by !== undefined ? toNumber(row.marked_by) : null,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
};

export const toAttendanceListDTO = (rows = []) => rows.map(toAttendanceDTO).filter(Boolean);
