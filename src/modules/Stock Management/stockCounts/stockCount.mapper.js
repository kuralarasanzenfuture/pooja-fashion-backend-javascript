import {
  toNumber,
  toIsoString,
  formatDateOnly,
  roundQty,
  roundMoney,
} from '../shared/stockManagement.utils.js';

export const toStockCountItemDTO = (row) => {
  if (!row) return null;

  const systemQty = roundQty(toNumber(row.system_quantity, 0));
  const countedQty = roundQty(toNumber(row.counted_quantity, 0));
  const varianceQty =
    row.variance_quantity !== undefined && row.variance_quantity !== null
      ? roundQty(toNumber(row.variance_quantity, 0))
      : roundQty(countedQty - systemQty);

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    stock_count_id: String(row.stock_count_id),
    product_id: String(row.product_id),
    product_code: row.product_code || null,
    product_name: row.product_name || null,
    variant_id: String(row.variant_id),
    variant_code: row.variant_code || null,
    variant_name: row.variant_name || null,
    system_quantity: systemQty,
    counted_quantity: countedQty,
    variance_quantity: varianceQty,
    unit_cost: roundMoney(toNumber(row.unit_cost, 0)),
    remarks: row.remarks || null,
    created_at: toIsoString(row.created_at),
  };
};

export const toStockCountDTO = (row) => {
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
    count_number: row.count_number,
    count_date: formatDateOnly(row.count_date),
    status: row.status,
    notes: row.notes || null,
    item_count:
      row.item_count !== undefined && row.item_count !== null
        ? parseInt(row.item_count, 10)
        : Array.isArray(row.items)
          ? row.items.length
          : undefined,
    ...(Array.isArray(row.items) ? { items: row.items.map(toStockCountItemDTO) } : {}),
    created_by: row.created_by ? String(row.created_by) : null,
    completed_by: row.completed_by ? String(row.completed_by) : null,
    posted_by: row.posted_by ? String(row.posted_by) : null,
    posted_at: toIsoString(row.posted_at),
    created_at: toIsoString(row.created_at),
  };
};

export const toStockCountsDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toStockCountDTO).filter(Boolean);
};
