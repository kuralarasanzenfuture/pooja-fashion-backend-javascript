import {
  toNumber,
  toIsoString,
  getLocalDateAndMinutes,
  ATTENDANCE_DEFAULT_TIMEZONE,
} from '../shared/employeeManagement.utils.js';

export const toAttendanceLogDTO = (row) => {
  if (!row) return null;

  const eventTimeIso = toIsoString(row.event_time);
  const localInfo = eventTimeIso
    ? getLocalDateAndMinutes(eventTimeIso, ATTENDANCE_DEFAULT_TIMEZONE)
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
    attendance_event: row.attendance_event,
    event_time: eventTimeIso,
    event_date: localInfo ? localInfo.date : null,
    event_time_local: localInfo ? localInfo.hhmm : null,
    attendance_source: row.attendance_source,
    device_name: row.device_name ?? null,
    device_identifier: row.device_identifier ?? null,
    external_event_id: row.external_event_id ?? null,
    latitude:
      row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : null,
    longitude:
      row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : null,
    remarks: row.remarks ?? null,
    recorded_by:
      row.recorded_by !== null && row.recorded_by !== undefined
        ? toNumber(row.recorded_by)
        : null,
    created_at: toIsoString(row.created_at),
  };
};

export const toAttendanceLogsDTO = (rows = []) => rows.map(toAttendanceLogDTO).filter(Boolean);
