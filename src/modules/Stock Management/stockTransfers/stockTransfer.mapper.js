import {
  toNumber,
  toIsoString,
  formatDateOnly,
  roundQty,
  roundMoney,
} from '../shared/stockManagement.utils.js';

export const toStockTransferItemDTO = (row) => {
  if (!row) return null;

  const transferQty = roundQty(toNumber(row.transfer_quantity, 0));
  const receivedQty = roundQty(toNumber(row.received_quantity, 0));

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    stock_transfer_id: String(row.stock_transfer_id),
    product_id: String(row.product_id),
    product_code: row.product_code || null,
    product_name: row.product_name || null,
    variant_id: String(row.variant_id),
    variant_code: row.variant_code || null,
    variant_name: row.variant_name || null,
    transfer_quantity: transferQty,
    received_quantity: receivedQty,
    pending_quantity: roundQty(Math.max(0, transferQty - receivedQty)),
    unit_cost: roundMoney(toNumber(row.unit_cost, 0)),
    remarks: row.remarks || null,
    created_at: toIsoString(row.created_at),
  };
};

export const toStockTransferDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    branch_id: String(row.branch_id),
    branch_code: row.branch_code || null,
    branch_name: row.branch_name || null,
    transfer_number: row.transfer_number,
    transfer_date: formatDateOnly(row.transfer_date),
    from_location_id: String(row.from_location_id),
    from_location_code: row.from_location_code || null,
    from_location_name: row.from_location_name || null,
    to_location_id: String(row.to_location_id),
    to_location_code: row.to_location_code || null,
    to_location_name: row.to_location_name || null,
    status: row.status,
    notes: row.notes || null,
    item_count:
      row.item_count !== undefined && row.item_count !== null
        ? parseInt(row.item_count, 10)
        : Array.isArray(row.items)
          ? row.items.length
          : undefined,
    ...(Array.isArray(row.items) ? { items: row.items.map(toStockTransferItemDTO) } : {}),
    created_by: row.created_by ? String(row.created_by) : null,
    shipped_by: row.shipped_by ? String(row.shipped_by) : null,
    shipped_at: toIsoString(row.shipped_at),
    received_by: row.received_by ? String(row.received_by) : null,
    received_at: toIsoString(row.received_at),
    created_at: toIsoString(row.created_at),
  };
};

export const toStockTransfersDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toStockTransferDTO).filter(Boolean);
};
