import {
  toNumber,
  toIsoString,
  formatDateOnly,
  roundQty,
  roundMoney,
} from '../shared/purchaseManagement.utils.js';

export const toPurchaseInvoiceItemDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    purchase_invoice_id: String(row.purchase_invoice_id),
    goods_receipt_item_id: row.goods_receipt_item_id ? String(row.goods_receipt_item_id) : null,
    product_id: String(row.product_id),
    variant_id: String(row.variant_id),
    unit_id: String(row.unit_id),
    unit_code: row.unit_code || null,
    unit_name: row.unit_name || null,
    sku_snapshot: row.sku_snapshot || null,
    product_name_snapshot: row.product_name_snapshot || null,
    variant_name_snapshot: row.variant_name_snapshot || null,
    quantity: roundQty(toNumber(row.quantity, 0)),
    unit_cost: roundMoney(toNumber(row.unit_cost, 0)),
    discount_amount: roundMoney(toNumber(row.discount_amount, 0)),
    taxable_amount: roundMoney(toNumber(row.taxable_amount, 0)),
    cgst_amount: roundMoney(toNumber(row.cgst_amount, 0)),
    sgst_amount: roundMoney(toNumber(row.sgst_amount, 0)),
    igst_amount: roundMoney(toNumber(row.igst_amount, 0)),
    line_total: roundMoney(toNumber(row.line_total, 0)),
    created_at: toIsoString(row.created_at),
  };
};

export const toPurchaseInvoiceDTO = (row) => {
  if (!row) return null;

  const grandTotal = roundMoney(toNumber(row.grand_total, 0));
  const paidAmount = roundMoney(toNumber(row.paid_amount, 0));
  const returnedAmount = roundMoney(toNumber(row.returned_amount, 0));
  const balanceDue = roundMoney(Math.max(0, grandTotal - paidAmount - returnedAmount));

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
    goods_receipt_id: row.goods_receipt_id ? String(row.goods_receipt_id) : null,
    grn_number: row.grn_number || null,
    invoice_number: row.invoice_number,
    supplier_invoice_number: row.supplier_invoice_number,
    invoice_date: formatDateOnly(row.invoice_date),
    due_date: formatDateOnly(row.due_date),
    status: row.status,
    subtotal: roundMoney(toNumber(row.subtotal, 0)),
    discount_amount: roundMoney(toNumber(row.discount_amount, 0)),
    taxable_amount: roundMoney(toNumber(row.taxable_amount, 0)),
    cgst_amount: roundMoney(toNumber(row.cgst_amount, 0)),
    sgst_amount: roundMoney(toNumber(row.sgst_amount, 0)),
    igst_amount: roundMoney(toNumber(row.igst_amount, 0)),
    cess_amount: roundMoney(toNumber(row.cess_amount, 0)),
    freight_amount: roundMoney(toNumber(row.freight_amount, 0)),
    other_charges: roundMoney(toNumber(row.other_charges, 0)),
    round_off: roundMoney(toNumber(row.round_off, 0)),
    grand_total: grandTotal,
    paid_amount: paidAmount,
    returned_amount: returnedAmount,
    balance_due: row.status === 'cancelled' ? 0 : balanceDue,
    notes: row.notes || null,
    item_count:
      row.item_count !== undefined && row.item_count !== null
        ? parseInt(row.item_count, 10)
        : Array.isArray(row.items)
          ? row.items.length
          : undefined,
    ...(Array.isArray(row.items) ? { items: row.items.map(toPurchaseInvoiceItemDTO) } : {}),
    posted_by: row.posted_by ? String(row.posted_by) : null,
    posted_at: toIsoString(row.posted_at),
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
};

export const toPurchaseInvoicesDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toPurchaseInvoiceDTO).filter(Boolean);
};
