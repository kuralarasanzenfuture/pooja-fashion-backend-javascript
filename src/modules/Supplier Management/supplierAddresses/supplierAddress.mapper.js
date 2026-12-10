import { toIsoString } from '../shared/supplierManagement.utils.js';

export const toSupplierAddressDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    supplier_id: String(row.supplier_id),
    supplier_code: row.supplier_code || null,
    supplier_name: row.supplier_name || null,
    address_type: row.address_type,
    address_name: row.address_name || null,
    contact_person: row.contact_person || null,
    phone: row.phone || null,
    address_line1: row.address_line1,
    address_line2: row.address_line2 || null,
    city: row.city || null,
    district: row.district || null,
    state: row.state || null,
    state_code: row.state_code || null,
    postal_code: row.postal_code || null,
    country: row.country || 'India',
    is_default_billing: Boolean(row.is_default_billing),
    is_default_shipping: Boolean(row.is_default_shipping),
    is_active: Boolean(row.is_active),
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
};

export const toSupplierAddressesDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toSupplierAddressDTO).filter(Boolean);
};

