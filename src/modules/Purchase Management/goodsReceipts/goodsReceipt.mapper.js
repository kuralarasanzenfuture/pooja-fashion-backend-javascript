import {
  toNumber,
  toIsoString,
  formatDateOnly,
  roundQty,
  roundMoney,
} from '../shared/purchaseManagement.utils.js';

export const toGoodsReceiptItemDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    goods_receipt_id: String(row.goods_receipt_id),
    purchase_order_item_id: row.purchase_order_item_id ? String(row.purchase_order_item_id) : null,
    product_id: String(row.product_id),
    product_code: row.product_code || null,
    product_name: row.product_name || null,
    variant_id: String(row.variant_id),
    variant_code: row.variant_code || null,
    variant_name: row.variant_name || null,
    unit_id: String(row.unit_id),
    unit_code: row.unit_code || null,
    unit_name: row.unit_name || null,
    received_quantity: roundQty(toNumber(row.received_quantity, 0)),
    accepted_quantity: roundQty(toNumber(row.accepted_quantity, 0)),
    rejected_quantity: roundQty(toNumber(row.rejected_quantity, 0)),
    unit_cost: roundMoney(toNumber(row.unit_cost, 0)),
    rejection_reason: row.rejection_reason || null,
    created_at: toIsoString(row.created_at),
  };
};

export const toGoodsReceiptDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    branch_id: String(row.branch_id),
    branch_code: row.branch_code || null,
    branch_name: row.branch_name || null,
    supplier_id: String(row.supplier_id),
    supplier_code: row.supplier_code || null,
    supplier_name: row.supplier_name || null,
    purchase_order_id: row.purchase_order_id ? String(row.purchase_order_id) : null,
    order_no: row.order_no || null,
    stock_location_id: String(row.stock_location_id),
    location_code: row.location_code || null,
    location_name: row.location_name || null,
    grn_number: row.grn_number,
    receipt_date: formatDateOnly(row.receipt_date),
    supplier_delivery_reference: row.supplier_delivery_reference || null,
    status: row.status,
    notes: row.notes || null,
    item_count:
      row.item_count !== undefined && row.item_count !== null
        ? parseInt(row.item_count, 10)
        : Array.isArray(row.items)
          ? row.items.length
          : undefined,
    ...(Array.isArray(row.items) ? { items: row.items.map(toGoodsReceiptItemDTO) } : {}),
    received_by: row.received_by ? String(row.received_by) : null,
    posted_by: row.posted_by ? String(row.posted_by) : null,
    posted_at: toIsoString(row.posted_at),
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
};

export const toGoodsReceiptsDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toGoodsReceiptDTO).filter(Boolean);
};
