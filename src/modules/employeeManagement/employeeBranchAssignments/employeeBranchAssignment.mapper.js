import { formatDateOnly, toIsoString } from '../shared/employeeManagement.utils.js';

export const toBranchAssignmentDTO = (row) => {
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
    is_primary: Boolean(row.is_primary),
    effective_from: formatDateOnly(row.effective_from),
    effective_to: formatDateOnly(row.effective_to),
    assignment_status: row.assignment_status,
    created_by:
      row.created_by !== null && row.created_by !== undefined ? String(row.created_by) : null,
    created_at: toIsoString(row.created_at),
  };
};

export const toBranchAssignmentsDTO = (rows = []) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toBranchAssignmentDTO).filter(Boolean);
};
