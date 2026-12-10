import { toIsoString } from '../shared/supplierManagement.utils.js';

export const toSupplierBankAccountDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    supplier_id: String(row.supplier_id),
    supplier_code: row.supplier_code || null,
    supplier_name: row.supplier_name || null,
    bank_name: row.bank_name,
    branch_name: row.branch_name || null,
    account_holder_name: row.account_holder_name,
    account_number: row.account_number,
    account_type: row.account_type,
    ifsc_code: row.ifsc_code || null,
    upi_id: row.upi_id || null,
    is_primary: Boolean(row.is_primary),
    is_active: Boolean(row.is_active),
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
};

export const toSupplierBankAccountsDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toSupplierBankAccountDTO).filter(Boolean);
};

