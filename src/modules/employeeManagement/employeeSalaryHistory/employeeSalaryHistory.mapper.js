import {
  formatDateOnly,
  roundMoney,
  toIsoString,
} from '../shared/employeeManagement.utils.js';

export const toSalaryHistoryDTO = (row) => {
  if (!row) return null;

  const effectiveFrom = formatDateOnly(row.effective_from);
  const effectiveTo = formatDateOnly(row.effective_to);
  const today = new Date().toISOString().slice(0, 10);
  const isCurrent =
    Boolean(effectiveFrom) &&
    effectiveFrom <= today &&
    (!effectiveTo || effectiveTo >= today);

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    employee_id: String(row.employee_id),
    employee_code: row.employee_code || null,
    employee_name: row.employee_name || null,
    salary_type: row.salary_type,
    basic_salary: roundMoney(row.basic_salary),
    allowances: roundMoney(row.allowances),
    deductions: roundMoney(row.deductions),
    gross_salary: roundMoney(row.gross_salary),
    net_salary: roundMoney(row.net_salary),
    effective_from: effectiveFrom,
    effective_to: effectiveTo,
    is_current: isCurrent,
    revision_reason: row.revision_reason || null,
    created_by:
      row.created_by !== null && row.created_by !== undefined ? String(row.created_by) : null,
    created_at: toIsoString(row.created_at),
  };
};

export const toSalaryHistoriesDTO = (rows = []) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toSalaryHistoryDTO).filter(Boolean);
};
