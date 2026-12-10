import { toNumber, toIsoString, roundQty } from '../shared/stockManagement.utils.js';

export const toStockReservationDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    branch_id: String(row.branch_id),
    branch_code: row.branch_code || null,
    branch_name: row.branch_name || null,
    stock_location_id: String(row.stock_location_id),
    location_code: row.location_code || null,
    location_name: row.location_name || null,
    product_id: String(row.product_id),
    product_code: row.product_code || null,
    product_name: row.product_name || null,
    variant_id: String(row.variant_id),
    variant_code: row.variant_code || null,
    variant_name: row.variant_name || null,
    reservation_number: row.reservation_number,
    reference_type: row.reference_type || null,
    reference_id: row.reference_id ? String(row.reference_id) : null,
    reserved_quantity: roundQty(toNumber(row.reserved_quantity, 0)),
    status: row.status,
    expires_at: toIsoString(row.expires_at),
    remarks: row.remarks || null,
    created_by: row.created_by ? String(row.created_by) : null,
    created_at: toIsoString(row.created_at),
    released_at: toIsoString(row.released_at),
  };
};

export const toStockReservationsDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toStockReservationDTO).filter(Boolean);
};
