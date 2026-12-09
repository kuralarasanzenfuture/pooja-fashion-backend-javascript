import { toNumber, toIsoString } from '../shared/customerManagement.utils.js';

export const toCustomerTransactionDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    branch_id: row.branch_id ? String(row.branch_id) : null,
    branch_code: row.branch_code || null,
    branch_name: row.branch_name || null,
    customer_id: String(row.customer_id),
    customer_code: row.customer_code || null,
    customer_name: row.customer_name || null,
    transaction_no: row.transaction_no,
    transaction_date: toIsoString(row.transaction_date),
    transaction_type: row.transaction_type,
    reference_type: row.reference_type || null,
    reference_id: row.reference_id ? String(row.reference_id) : null,
    reference_no: row.reference_no || null,
    debit_amount: toNumber(row.debit_amount, 0),
    credit_amount: toNumber(row.credit_amount, 0),
    ...(row.running_balance !== undefined && row.running_balance !== null
      ? { running_balance: toNumber(row.running_balance, 0) }
      : {}),
    description: row.description || null,
    created_by: row.created_by ? String(row.created_by) : null,
    created_at: toIsoString(row.created_at),
  };
};

export const toCustomerTransactionsDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toCustomerTransactionDTO).filter(Boolean);
};

export const toCustomerOutstandingDTO = (row) => {
  if (!row) return null;

  const creditLimit = toNumber(row.credit_limit, 0);
  const outstandingBalance = toNumber(row.outstanding_balance, 0);

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    customer_code: row.customer_code,
    display_name: row.display_name,
    customer_type: row.customer_type,
    phone: row.phone || null,
    group_code: row.group_code || null,
    group_name: row.group_name || null,
    status: row.status,
    credit_limit: creditLimit,
    credit_days: parseInt(row.credit_days ?? 0, 10),
    total_debit: toNumber(row.total_debit, 0),
    total_credit: toNumber(row.total_credit, 0),
    outstanding_balance: outstandingBalance,
    available_credit: creditLimit > 0 ? Math.max(0, Number((creditLimit - outstandingBalance).toFixed(2))) : null,
  };
};

