import { toNumber, toIsoString, formatDateOnly, roundMoney } from '../shared/purchaseManagement.utils.js';
import { toPurchasePaymentAllocationDTO } from '../purchasePaymentAllocations/purchasePaymentAllocation.mapper.js';

export const toPurchasePaymentDTO = (row) => {
  if (!row) return null;

  const amount = roundMoney(toNumber(row.amount, 0));
  const allocated = roundMoney(toNumber(row.allocated_amount, 0));

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    branch_id: String(row.branch_id),
    branch_code: row.branch_code || null,
    branch_name: row.branch_name || null,
    supplier_id: String(row.supplier_id),
    supplier_code: row.supplier_code || null,
    supplier_name: row.supplier_name || null,
    payment_number: row.payment_number,
    payment_date: formatDateOnly(row.payment_date),
    payment_method: row.payment_method,
    amount,
    allocated_amount: allocated,
    unallocated_amount: row.status === 'cancelled' ? 0 : roundMoney(Math.max(0, amount - allocated)),
    reference_number: row.reference_number || null,
    bank_account_id: row.bank_account_id ? String(row.bank_account_id) : null,
    status: row.status,
    notes: row.notes || null,
    ...(Array.isArray(row.allocations)
      ? { allocations: row.allocations.map(toPurchasePaymentAllocationDTO) }
      : {}),
    created_by: row.created_by ? String(row.created_by) : null,
    posted_by: row.posted_by ? String(row.posted_by) : null,
    posted_at: toIsoString(row.posted_at),
    created_at: toIsoString(row.created_at),
  };
};

export const toPurchasePaymentsDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toPurchasePaymentDTO).filter(Boolean);
};
