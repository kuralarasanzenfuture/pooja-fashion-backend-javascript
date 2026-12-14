import { toIsoString } from '../shared/pos.utils.js';

export const toPosRegisterDTO = (row) => {
  if (!row) return null;
  return {
    id: String(row.id),
    company_id: String(row.company_id),
    branch_id: String(row.branch_id),
    branch_code: row.branch_code || null,
    branch_name: row.branch_name || null,
    register_code: row.register_code,
    register_name: row.register_name,
    stock_location_id: String(row.stock_location_id),
    location_code: row.location_code || null,
    location_name: row.location_name || null,
    location_type: row.location_type || null,
    is_active: Boolean(row.is_active),
    is_default: Boolean(row.is_default),
    active_session_id: row.active_session_id ? String(row.active_session_id) : null,
    active_session_number: row.active_session_number || null,
    created_by: row.created_by !== null && row.created_by !== undefined ? String(row.created_by) : null,
    updated_by: row.updated_by !== null && row.updated_by !== undefined ? String(row.updated_by) : null,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
};

export const toPosRegistersDTO = (rows = []) => rows.map(toPosRegisterDTO).filter(Boolean);
