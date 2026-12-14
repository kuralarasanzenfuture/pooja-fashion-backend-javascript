import { toIsoString, toNumber } from '../shared/pos.utils.js';

export const toPosSessionDTO = (row) => {
  if (!row) return null;
  return {
    id: String(row.id),
    company_id: String(row.company_id),
    branch_id: String(row.branch_id),
    branch_code: row.branch_code || null,
    branch_name: row.branch_name || null,
    pos_register_id: String(row.pos_register_id),
    register_code: row.register_code || null,
    register_name: row.register_name || null,
    stock_location_id: row.stock_location_id ? String(row.stock_location_id) : null,
    session_number: row.session_number,
    cashier_user_id: String(row.cashier_user_id),
    cashier_username: row.cashier_username || null,
    opened_at: toIsoString(row.opened_at),
    opening_cash: toNumber(row.opening_cash, 0),
    closed_at: toIsoString(row.closed_at),
    expected_cash: toNumber(row.expected_cash, 0),
    actual_cash: row.actual_cash !== null && row.actual_cash !== undefined ? toNumber(row.actual_cash) : null,
    cash_difference:
      row.cash_difference !== null && row.cash_difference !== undefined ? toNumber(row.cash_difference) : null,
    status: row.status,
    opening_notes: row.opening_notes || null,
    closing_notes: row.closing_notes || null,
    created_at: toIsoString(row.created_at),
  };
};

export const toPosSessionsDTO = (rows = []) => rows.map(toPosSessionDTO).filter(Boolean);
