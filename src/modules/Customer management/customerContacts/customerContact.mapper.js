import { toIsoString } from '../shared/customerManagement.utils.js';

export const toCustomerContactDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    customer_id: String(row.customer_id),
    customer_code: row.customer_code || null,
    customer_name: row.customer_name || null,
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

export const toCustomerContactsDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toCustomerContactDTO).filter(Boolean);
};

