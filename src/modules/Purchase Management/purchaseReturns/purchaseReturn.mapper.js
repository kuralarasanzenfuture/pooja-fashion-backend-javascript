import {
  toNumber,
  toIsoString,
  formatDateOnly,
  roundQty,
  roundMoney,
} from '../shared/purchaseManagement.utils.js';

export const toPurchaseReturnItemDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    purchase_return_id: String(row.purchase_return_id),
    purchase_invoice_item_id: String(row.purchase_invoice_item_id),
    product_id: String(row.product_id),
    product_code: row.product_code || null,
    product_name: row.product_name || null,
    variant_id: String(row.variant_id),
    variant_code: row.variant_code || null,
    variant_name: row.variant_name || null,
    quantity: roundQty(toNumber(row.quantity, 0)),
    unit_cost: roundMoney(toNumber(row.unit_cost, 0)),
    tax_amount: roundMoney(toNumber(row.tax_amount, 0)),
    line_total: roundMoney(toNumber(row.line_total, 0)),
    created_at: toIsoString(row.created_at),
  };
};

export const toPurchaseReturnDTO = (row) => {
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
    purchase_invoice_id: String(row.purchase_invoice_id),
    invoice_number: row.invoice_number || null,
    supplier_invoice_number: row.supplier_invoice_number || null,
    return_number: row.return_number,
    supplier_credit_note_number: row.supplier_credit_note_number || null,
    return_date: formatDateOnly(row.return_date),
    reason: row.reason || null,
    settlement_type: row.settlement_type,
    status: row.status,
    subtotal: roundMoney(toNumber(row.subtotal, 0)),
    tax_amount: roundMoney(toNumber(row.tax_amount, 0)),
    grand_total: roundMoney(toNumber(row.grand_total, 0)),
    item_count:
      row.item_count !== undefined && row.item_count !== null
        ? parseInt(row.item_count, 10)
        : Array.isArray(row.items)
          ? row.items.length
          : undefined,
    ...(Array.isArray(row.items) ? { items: row.items.map(toPurchaseReturnItemDTO) } : {}),
    posted_by: row.posted_by ? String(row.posted_by) : null,
    posted_at: toIsoString(row.posted_at),
    created_at: toIsoString(row.created_at),
  };
};

export const toPurchaseReturnsDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toPurchaseReturnDTO).filter(Boolean);
};
