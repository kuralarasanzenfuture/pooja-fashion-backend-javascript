import {
  decryptSensitiveValue,
  maskSensitiveNumber,
  toIsoString,
} from '../shared/employeeManagement.utils.js';

export const toEmployeeBankAccountDTO = (row, { revealSensitive = false } = {}) => {
  if (!row) return null;

  const decrypted = decryptSensitiveValue(row.account_number_encrypted);
  const last4 = row.account_number_last4 || (decrypted ? decrypted.slice(-4) : null);
  const masked = decrypted
    ? maskSensitiveNumber(decrypted, 4)
    : last4
      ? `****${last4}`
      : null;

  const dto = {
    id: String(row.id),
    company_id: String(row.company_id),
    employee_id: String(row.employee_id),
    employee_code: row.employee_code || null,
    employee_name: row.employee_name || null,
    bank_name: row.bank_name,
    branch_name: row.branch_name || null,
    account_holder_name: row.account_holder_name,
    account_number_last4: last4,
    account_number_masked: masked,
    has_account_number: Boolean(row.account_number_encrypted),
    account_type: row.account_type || null,
    ifsc_code: row.ifsc_code || null,
    is_primary: Boolean(row.is_primary),
    is_active: Boolean(row.is_active),
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };

  if (revealSensitive && decrypted) {
    dto.account_number = decrypted;
  }

  return dto;
};

export const toEmployeeBankAccountsDTO = (rows = [], options = {}) => {
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => toEmployeeBankAccountDTO(row, options)).filter(Boolean);
};
