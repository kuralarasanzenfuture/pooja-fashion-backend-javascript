import { formatDateOnly, toIsoString } from '../shared/employeeManagement.utils.js';
import { toBranchAssignmentDTO } from '../employeeBranchAssignments/employeeBranchAssignment.mapper.js';
import { toEmergencyContactDTO } from '../employeeEmergencyContacts/employeeEmergencyContact.mapper.js';
import { toEmployeeBankAccountDTO } from '../employeeBankAccounts/employeeBankAccount.mapper.js';
import { toEmployeeDocumentDTO } from '../employeeDocuments/employeeDocument.mapper.js';
import { toSalaryHistoryDTO } from '../employeeSalaryHistory/employeeSalaryHistory.mapper.js';
import { toShiftAssignmentDTO } from '../employeeShiftAssignments/employeeShiftAssignment.mapper.js';

export const toEmployeeDTO = (row, options = {}) => {
  if (!row) return null;

  const fullName = [row.first_name, row.middle_name, row.last_name]
    .map((p) => (p ? String(p).trim() : ''))
    .filter(Boolean)
    .join(' ');

  const dto = {
    id: String(row.id),
    company_id: String(row.company_id),
    company_name: row.company_name || null,
    user_id: row.user_id !== null && row.user_id !== undefined ? String(row.user_id) : null,
    username: row.username || null,
    employee_code: row.employee_code,

    first_name: row.first_name,
    middle_name: row.middle_name || null,
    last_name: row.last_name || null,
    full_name: fullName,

    email: row.email || null,
    mobile: row.mobile || null,
    alternate_mobile: row.alternate_mobile || null,
    gender: row.gender || null,
    date_of_birth: formatDateOnly(row.date_of_birth),
    blood_group: row.blood_group || null,

    current_address_line1: row.current_address_line1 || null,
    current_address_line2: row.current_address_line2 || null,
    current_area: row.current_area || null,
    current_city: row.current_city || null,
    current_district: row.current_district || null,
    current_state: row.current_state || null,
    current_country: row.current_country || 'India',
    current_postal_code: row.current_postal_code || null,

    permanent_address_line1: row.permanent_address_line1 || null,
    permanent_address_line2: row.permanent_address_line2 || null,
    permanent_area: row.permanent_area || null,
    permanent_city: row.permanent_city || null,
    permanent_district: row.permanent_district || null,
    permanent_state: row.permanent_state || null,
    permanent_country: row.permanent_country || 'India',
    permanent_postal_code: row.permanent_postal_code || null,
    permanent_address_same_as_current: Boolean(row.permanent_address_same_as_current),

    joining_date: formatDateOnly(row.joining_date),
    confirmation_date: formatDateOnly(row.confirmation_date),
    leaving_date: formatDateOnly(row.leaving_date),

    department_id:
      row.department_id !== null && row.department_id !== undefined
        ? String(row.department_id)
        : null,
    department_code: row.department_code || null,
    department_name: row.department_name || null,

    designation_id:
      row.designation_id !== null && row.designation_id !== undefined
        ? String(row.designation_id)
        : null,
    designation_code: row.designation_code || null,
    designation_name: row.designation_name || null,

    employment_type: row.employment_type,
    employment_status: row.employment_status,

    reporting_manager_id:
      row.reporting_manager_id !== null && row.reporting_manager_id !== undefined
        ? String(row.reporting_manager_id)
        : null,
    reporting_manager_code: row.reporting_manager_code || null,
    reporting_manager_name: row.reporting_manager_name || null,

    primary_branch_id:
      row.primary_branch_id !== null && row.primary_branch_id !== undefined
        ? String(row.primary_branch_id)
        : null,
    primary_branch_code: row.primary_branch_code || null,
    primary_branch_name: row.primary_branch_name || null,

    profile_image_url: row.profile_image_url || null,
    profile_image_key: row.profile_image_key || null,
    notes: row.notes || null,

    created_by:
      row.created_by !== null && row.created_by !== undefined ? String(row.created_by) : null,
    updated_by:
      row.updated_by !== null && row.updated_by !== undefined ? String(row.updated_by) : null,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };

  if (Array.isArray(row.branch_assignments)) {
    dto.branch_assignments = row.branch_assignments.map(toBranchAssignmentDTO);
  }
  if (Array.isArray(row.emergency_contacts)) {
    dto.emergency_contacts = row.emergency_contacts.map(toEmergencyContactDTO);
  }
  if (Array.isArray(row.bank_accounts)) {
    dto.bank_accounts = row.bank_accounts.map((item) => toEmployeeBankAccountDTO(item, options));
  }
  if (Array.isArray(row.documents)) {
    dto.documents = row.documents.map((item) => toEmployeeDocumentDTO(item, options));
  }
  if (Array.isArray(row.salary_history)) {
    dto.salary_history = row.salary_history.map(toSalaryHistoryDTO);
  }
  if (Array.isArray(row.shift_assignments)) {
    dto.shift_assignments = row.shift_assignments.map(toShiftAssignmentDTO);
  }

  return dto;
};

export const toEmployeesDTO = (rows = [], options = {}) => {
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => toEmployeeDTO(row, options)).filter(Boolean);
};
