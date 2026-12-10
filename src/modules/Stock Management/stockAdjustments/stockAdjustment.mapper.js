import {
  toNumber,
  toIsoString,
  formatDateOnly,
  roundQty,
  roundMoney,
} from '../shared/stockManagement.utils.js';

export const toStockAdjustmentItemDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    stock_adjustment_id: String(row.stock_adjustment_id),
    product_id: String(row.product_id),
    product_code: row.product_code || null,
    product_name: row.product_name || null,
    variant_id: String(row.variant_id),
    variant_code: row.variant_code || null,
    variant_name: row.variant_name || null,
    adjustment_type: row.adjustment_type,
    quantity: roundQty(toNumber(row.quantity, 0)),
    unit_cost: roundMoney(toNumber(row.unit_cost, 0)),
    remarks: row.remarks || null,
    created_at: toIsoString(row.created_at),
  };
};

export const toStockAdjustmentDTO = (row) => {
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
    adjustment_number: row.adjustment_number,
    adjustment_date: formatDateOnly(row.adjustment_date),
    adjustment_reason: row.adjustment_reason,
    status: row.status,
    remarks: row.remarks || null,
    item_count:
      row.item_count !== undefined && row.item_count !== null
        ? parseInt(row.item_count, 10)
        : Array.isArray(row.items)
          ? row.items.length
          : undefined,
    ...(Array.isArray(row.items) ? { items: row.items.map(toStockAdjustmentItemDTO) } : {}),
    created_by: row.created_by ? String(row.created_by) : null,
    posted_by: row.posted_by ? String(row.posted_by) : null,
    posted_at: toIsoString(row.posted_at),
    created_at: toIsoString(row.created_at),
  };
};

export const toStockAdjustmentsDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toStockAdjustmentDTO).filter(Boolean);
};
