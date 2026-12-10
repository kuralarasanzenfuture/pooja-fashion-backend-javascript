import { toNumber, toIsoString, formatDateOnly, roundMoney } from '../shared/purchaseManagement.utils.js';

export const toPurchasePaymentAllocationDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    purchase_payment_id: String(row.purchase_payment_id),
    payment_number: row.payment_number || null,
    payment_date: formatDateOnly(row.payment_date),
    payment_status: row.payment_status || null,
    purchase_invoice_id: String(row.purchase_invoice_id),
    invoice_number: row.invoice_number || null,
    supplier_invoice_number: row.supplier_invoice_number || null,
    invoice_grand_total:
      row.invoice_grand_total !== undefined && row.invoice_grand_total !== null
        ? roundMoney(toNumber(row.invoice_grand_total, 0))
        : undefined,
    supplier_id: row.supplier_id ? String(row.supplier_id) : undefined,
    supplier_code: row.supplier_code || undefined,
    supplier_name: row.supplier_name || undefined,
    allocated_amount: roundMoney(toNumber(row.allocated_amount, 0)),
    created_at: toIsoString(row.created_at),
  };
};

export const toPurchasePaymentAllocationsDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toPurchasePaymentAllocationDTO).filter(Boolean);
};
