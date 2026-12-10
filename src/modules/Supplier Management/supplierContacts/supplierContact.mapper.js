import { toIsoString } from '../shared/supplierManagement.utils.js';

export const toSupplierContactDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    supplier_id: String(row.supplier_id),
    supplier_code: row.supplier_code || null,
    supplier_name: row.supplier_name || null,
    contact_name: row.contact_name,
    designation: row.designation || null,
    phone: row.phone || null,
    alternate_phone: row.alternate_phone || null,
    email: row.email || null,
    is_primary: Boolean(row.is_primary),
    is_active: Boolean(row.is_active),
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
};

export const toSupplierContactsDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toSupplierContactDTO).filter(Boolean);
};

