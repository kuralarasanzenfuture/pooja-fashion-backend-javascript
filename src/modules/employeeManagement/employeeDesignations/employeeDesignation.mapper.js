import { toIsoString } from '../shared/employeeManagement.utils.js';

export const toEmployeeDesignationDTO = (row) => {
  if (!row) return null;
  return {
    id: String(row.id),
    company_id: String(row.company_id),
    company_name: row.company_name || null,
    department_id: row.department_id ? String(row.department_id) : null,
    department_code: row.department_code || null,
    department_name: row.department_name || null,
    designation_code: row.designation_code,
    designation_name: row.designation_name,
    description: row.description || null,
    is_active: Boolean(row.is_active),
    status: row.is_active ? 'Active' : 'Inactive',
    employees_count:
      row.employees_count !== undefined ? Number(row.employees_count || 0) : undefined,
    created_by: row.created_by !== null && row.created_by !== undefined ? String(row.created_by) : null,
    updated_by: row.updated_by !== null && row.updated_by !== undefined ? String(row.updated_by) : null,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
};

export const toEmployeeDesignationsDTO = (rows = []) =>
  rows.map(toEmployeeDesignationDTO).filter(Boolean);
