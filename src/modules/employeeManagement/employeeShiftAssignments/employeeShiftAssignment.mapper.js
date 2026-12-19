import {
  formatDateOnly,
  formatTimeShort,
  toIsoString,
} from '../shared/employeeManagement.utils.js';

export const toShiftAssignmentDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    employee_id: String(row.employee_id),
    employee_code: row.employee_code || null,
    employee_name: row.employee_name || null,
    branch_id: String(row.branch_id),
    branch_code: row.branch_code || null,
    branch_name: row.branch_name || null,
    shift_id: String(row.shift_id),
    shift_code: row.shift_code || null,
    shift_name: row.shift_name || null,
    start_time: row.start_time ? formatTimeShort(row.start_time) : null,
    end_time: row.end_time ? formatTimeShort(row.end_time) : null,
    effective_from: formatDateOnly(row.effective_from),
    effective_to: formatDateOnly(row.effective_to),
    assignment_status: row.assignment_status,
    status: row.assignment_status === 'active' ? 'Active' : 'Inactive',
    assigned_by:
      row.assigned_by !== null && row.assigned_by !== undefined ? String(row.assigned_by) : null,
    created_at: toIsoString(row.created_at),
  };
};

export const toShiftAssignmentsDTO = (rows = []) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toShiftAssignmentDTO).filter(Boolean);
};
