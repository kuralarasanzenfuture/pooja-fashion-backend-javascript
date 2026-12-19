import { formatTimeShort, toIsoString } from '../shared/employeeManagement.utils.js';

export const toEmployeeShiftDTO = (row) => {
  if (!row) return null;

  const breakMinutes = Number(row.break_minutes || 0);
  const graceMinutes = Number(row.grace_minutes || 0);

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    company_name: row.company_name || null,
    shift_code: row.shift_code,
    shift_name: row.shift_name,
    start_time: formatTimeShort(row.start_time),
    end_time: formatTimeShort(row.end_time),
    break_minutes: breakMinutes,
    grace_minutes: graceMinutes,
    break_label: `${breakMinutes} min`,
    grace_label: `${graceMinutes} min`,
    description: row.description || null,
    is_active: Boolean(row.is_active),
    status: row.is_active ? 'Active' : 'Inactive',
    ...(row.active_assignments_count !== undefined
      ? { active_assignments_count: Number(row.active_assignments_count) }
      : {}),
    created_by:
      row.created_by !== null && row.created_by !== undefined ? String(row.created_by) : null,
    updated_by:
      row.updated_by !== null && row.updated_by !== undefined ? String(row.updated_by) : null,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
};

export const toEmployeeShiftsDTO = (rows = []) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toEmployeeShiftDTO).filter(Boolean);
};
