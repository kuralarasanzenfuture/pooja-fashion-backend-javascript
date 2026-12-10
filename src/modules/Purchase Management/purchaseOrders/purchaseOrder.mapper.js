import {
  toNumber,
  toIsoString,
  formatDateOnly,
  roundQty,
  roundMoney,
  roundUnitCost,
} from '../shared/purchaseManagement.utils.js';

export const toPurchaseOrderItemDTO = (row) => {
  if (!row) return null;

  const ordered = roundQty(toNumber(row.ordered_quantity, 0));
  const received = roundQty(toNumber(row.received_quantity, 0));

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    purchase_order_id: String(row.purchase_order_id),
    product_id: String(row.product_id),
    variant_id: String(row.variant_id),
    unit_id: String(row.unit_id),
    unit_code: row.unit_code || null,
    unit_name: row.unit_name || null,
    sku: row.sku,
    product_name: row.product_name,
    variant_name: row.variant_name || null,
    ordered_quantity: ordered,
    received_quantity: received,
    pending_quantity: roundQty(Math.max(0, ordered - received)),
    unit_cost: roundUnitCost(toNumber(row.unit_cost, 0)),
    discount_amount: roundMoney(toNumber(row.discount_amount, 0)),
    tax_rate: toNumber(row.tax_rate, 0),
    tax_amount: roundMoney(toNumber(row.tax_amount, 0)),
    line_total: roundMoney(toNumber(row.line_total, 0)),
    remarks: row.remarks || null,
    created_at: toIsoString(row.created_at),
  };
};

export const toPurchaseOrderDTO = (row) => {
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
    order_no: row.order_no,
    order_date: formatDateOnly(row.order_date),
    expected_delivery_date: formatDateOnly(row.expected_delivery_date),
    supplier_reference: row.supplier_reference || null,
    order_status: row.order_status,
    subtotal: roundMoney(toNumber(row.subtotal, 0)),
    discount_amount: roundMoney(toNumber(row.discount_amount, 0)),
    tax_amount: roundMoney(toNumber(row.tax_amount, 0)),
    grand_total: roundMoney(toNumber(row.grand_total, 0)),
    notes: row.notes || null,
    item_count:
      row.item_count !== undefined && row.item_count !== null
        ? parseInt(row.item_count, 10)
        : Array.isArray(row.items)
          ? row.items.length
          : undefined,
    ...(Array.isArray(row.items) ? { items: row.items.map(toPurchaseOrderItemDTO) } : {}),
    created_by: row.created_by ? String(row.created_by) : null,
    approved_by: row.approved_by ? String(row.approved_by) : null,
    approved_at: toIsoString(row.approved_at),
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
};

export const toPurchaseOrdersDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toPurchaseOrderDTO).filter(Boolean);
};
