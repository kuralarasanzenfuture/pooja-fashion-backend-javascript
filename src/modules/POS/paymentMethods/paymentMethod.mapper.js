import { toIsoString } from '../shared/pos.utils.js';

export const toPaymentMethodDTO = (row) => {
  if (!row) return null;
  return {
    id: String(row.id),
    company_id: String(row.company_id),
    method_code: row.method_code,
    method_name: row.method_name,
    method_type: row.method_type,
    requires_reference: Boolean(row.requires_reference),
    is_active: Boolean(row.is_active),
    display_order: Number(row.display_order || 0),
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
};

export const toPaymentMethodsDTO = (rows = []) => rows.map(toPaymentMethodDTO).filter(Boolean);
