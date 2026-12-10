import { toNumber, toIsoString } from '../shared/supplierManagement.utils.js';

export const toSupplierDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    company_name: row.company_name || null,
    company_code: row.company_code || null,
    supplier_group_id: row.supplier_group_id ? String(row.supplier_group_id) : null,
    group_code: row.group_code || null,
    group_name: row.group_name || null,
    supplier_code: row.supplier_code,
    supplier_type: row.supplier_type,
    supplier_name: row.supplier_name,
    display_name: row.display_name || row.supplier_name,
    contact_person: row.contact_person || null,
    phone: row.phone || null,
    alternate_phone: row.alternate_phone || null,
    email: row.email || null,
    website: row.website || null,
    gst_registration_type: row.gst_registration_type,
    gstin: row.gstin || null,
    pan_number: row.pan_number || null,
    credit_limit: toNumber(row.credit_limit, 0),
    credit_days: parseInt(row.credit_days ?? 0, 10),
    opening_balance: toNumber(row.opening_balance, 0),
    opening_balance_type: row.opening_balance_type || 'payable',
    notes: row.notes || null,
    status: row.status,
    total_credit: toNumber(row.total_credit, 0),
    total_debit: toNumber(row.total_debit, 0),
    outstanding_balance: toNumber(row.outstanding_balance, 0),
    ...(Array.isArray(row.addresses) ? { addresses: row.addresses } : {}),
    ...(Array.isArray(row.contacts) ? { contacts: row.contacts } : {}),
    ...(Array.isArray(row.bank_accounts) ? { bank_accounts: row.bank_accounts } : {}),
    ...(Array.isArray(row.documents) ? { documents: row.documents } : {}),
    created_by: row.created_by ? String(row.created_by) : null,
    updated_by: row.updated_by ? String(row.updated_by) : null,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
};

export const toSuppliersDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toSupplierDTO).filter(Boolean);
};

