import { toNumber, toIsoString } from '../shared/customerManagement.utils.js';

const formatDateOnly = (val) => {
  if (!val) return null;
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
  const iso = toIsoString(val);
  return iso ? iso.slice(0, 10) : null;
};

export const toCustomerReceiptDTO = (row) => {
  if (!row) return null;

  const amount = toNumber(row.amount, 0);
  const allocatedAmount = toNumber(row.allocated_amount, 0);

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    branch_id: row.branch_id ? String(row.branch_id) : null,
    branch_code: row.branch_code || null,
    branch_name: row.branch_name || null,
    customer_id: String(row.customer_id),
    customer_code: row.customer_code || null,
    customer_name: row.customer_name || null,
    receipt_no: row.receipt_no,
    receipt_date: toIsoString(row.receipt_date),
    amount,
    allocated_amount: allocatedAmount,
    unallocated_amount: Math.max(0, Number((amount - allocatedAmount).toFixed(2))),
    payment_method: row.payment_method,
    reference_no: row.reference_no || null,
    bank_name: row.bank_name || null,
    cheque_no: row.cheque_no || null,
    cheque_date: formatDateOnly(row.cheque_date),
    notes: row.notes || null,
    status: row.status,
    ...(Array.isArray(row.allocations) ? { allocations: row.allocations } : {}),
    cancelled_at: toIsoString(row.cancelled_at),
    cancelled_by: row.cancelled_by ? String(row.cancelled_by) : null,
    cancellation_reason: row.cancellation_reason || null,
    created_by: row.created_by ? String(row.created_by) : null,
    updated_by: row.updated_by ? String(row.updated_by) : null,
    created_at: toIsoString(row.created_at),
    updated_at: toIsoString(row.updated_at),
  };
};

export const toCustomerReceiptsDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toCustomerReceiptDTO).filter(Boolean);
};

