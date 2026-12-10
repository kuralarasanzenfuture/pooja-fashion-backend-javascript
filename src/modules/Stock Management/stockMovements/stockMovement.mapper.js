import { toNumber, toIsoString, roundQty, roundMoney } from '../shared/stockManagement.utils.js';

export const toStockMovementDTO = (row) => {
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
    movement_number: row.movement_number,
    movement_date: toIsoString(row.movement_date),
    movement_type: row.movement_type,
    source_type: row.source_type || null,
    source_id: row.source_id ? String(row.source_id) : null,
    source_item_id: row.source_item_id ? String(row.source_item_id) : null,
    quantity_in: roundQty(toNumber(row.quantity_in, 0)),
    quantity_out: roundQty(toNumber(row.quantity_out, 0)),
    unit_cost: roundMoney(toNumber(row.unit_cost, 0)),
    balance_after:
      row.balance_after !== null && row.balance_after !== undefined
        ? roundQty(toNumber(row.balance_after, 0))
        : null,
    remarks: row.remarks || null,
    created_by: row.created_by ? String(row.created_by) : null,
    created_at: toIsoString(row.created_at),
  };
};

export const toStockMovementsDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toStockMovementDTO).filter(Boolean);
};
