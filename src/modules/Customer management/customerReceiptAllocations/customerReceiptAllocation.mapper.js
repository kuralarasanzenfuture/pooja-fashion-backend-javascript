import { toNumber, toIsoString } from '../shared/customerManagement.utils.js';

export const toCustomerReceiptAllocationDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    customer_id: String(row.customer_id),
    customer_code: row.customer_code || null,
    customer_name: row.customer_name || null,
    receipt_id: String(row.receipt_id),
    receipt_no: row.receipt_no || null,
    receipt_amount: row.receipt_amount !== undefined ? toNumber(row.receipt_amount, 0) : undefined,
    sales_id: String(row.sales_id),
    allocated_amount: toNumber(row.allocated_amount, 0),
    allocated_at: toIsoString(row.allocated_at),
    created_by: row.created_by ? String(row.created_by) : null,
  };
};

export const toCustomerReceiptAllocationsDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toCustomerReceiptAllocationDTO).filter(Boolean);
};

