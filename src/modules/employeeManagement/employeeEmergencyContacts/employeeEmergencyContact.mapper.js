import { toIsoString } from '../shared/employeeManagement.utils.js';

export const toEmergencyContactDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    employee_id: String(row.employee_id),
    employee_code: row.employee_code || null,
    employee_name: row.employee_name || null,
    contact_name: row.contact_name,
    relationship: row.relationship,
    mobile: row.mobile,
    alternate_mobile: row.alternate_mobile || null,
    is_primary: Boolean(row.is_primary),
    created_at: toIsoString(row.created_at),
  };
};

export const toEmergencyContactsDTO = (rows = []) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toEmergencyContactDTO).filter(Boolean);
};
