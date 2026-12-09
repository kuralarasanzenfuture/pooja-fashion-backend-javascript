import { toNumber, toIsoString } from '../shared/customerManagement.utils.js';

const formatDateOnly = (val) => {
  if (!val) return null;
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
  const iso = toIsoString(val);
  return iso ? iso.slice(0, 10) : null;
};

export const toCustomerDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    company_name: row.company_name || null,
    company_code: row.company_code || null,
    customer_group_id: row.customer_group_id ? String(row.customer_group_id) : null,
    group_code: row.group_code || null,
    group_name: row.group_name || null,
    customer_code: row.customer_code,
    customer_type: row.customer_type,
    first_name: row.first_name || null,
    last_name: row.last_name || null,
    business_name: row.business_name || null,
    display_name: row.display_name,
    phone: row.phone || null,
    alternate_phone: row.alternate_phone || null,
    email: row.email || null,
    gender: row.gender || null,
    date_of_birth: formatDateOnly(row.date_of_birth),
    anniversary_date: formatDateOnly(row.anniversary_date),
    gst_registration_type: row.gst_registration_type,
    gstin: row.gstin || null,
    pan_number: row.pan_number || null,
    credit_limit: toNumber(row.credit_limit, 0),
    credit_days: parseInt(row.credit_days ?? 0, 10),
    notes: row.notes || null,
    status: row.status,
    total_debit: toNumber(row.total_debit, 0),
    total_credit: toNumber(row.total_credit, 0),
    outstanding_balance: toNumber(row.outstanding_balance, 0),
    ...(Array.isArray(row.addresses) ? { addresses: row.addresses } : {}),
    ...(Array.isArray(row.contacts) ? { contacts: row.contacts } : {}),
    ...(Array.isArray(row.documents) ? { documents: row.documents } : {}),
    created_by: row.created_by ? String(row.created_by) : null,
    updated_by: row.updated_by ? String(row.updated_by) : null,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
};

export const toCustomersDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toCustomerDTO).filter(Boolean);
};

