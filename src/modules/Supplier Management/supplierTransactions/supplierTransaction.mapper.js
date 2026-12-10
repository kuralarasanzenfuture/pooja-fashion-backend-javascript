import { toNumber, toIsoString } from '../shared/supplierManagement.utils.js';

const formatDateOnly = (val) => {
  if (!val) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString().slice(0, 10);
  }
  const str = String(val).trim();
  if (!str) return null;
  return str.length >= 10 ? str.slice(0, 10) : str;
};

export const toSupplierTransactionDTO = (row) => {
  if (!row) return null;

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    branch_id: row.branch_id ? String(row.branch_id) : null,
    branch_code: row.branch_code || null,
    branch_name: row.branch_name || null,
    supplier_id: String(row.supplier_id),
    supplier_code: row.supplier_code || null,
    supplier_name: row.supplier_name || null,
    transaction_no: row.transaction_no,
    transaction_date: formatDateOnly(row.transaction_date),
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

export const toSupplierTransactionsDTO = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map(toSupplierTransactionDTO).filter(Boolean);
};

/**
 * Supplier Accounts Payable rule:
 * Credit increases what we owe the supplier; Debit decreases payable (payments / returns / advances).
 * outstanding_payable = total_credit - total_debit
 */
export const toSupplierOutstandingDTO = (row) => {
  if (!row) return null;

  const creditLimit = toNumber(row.credit_limit, 0);
  const totalDebit = toNumber(row.total_debit, 0);
  const totalCredit = toNumber(row.total_credit, 0);
  const outstandingPayable =
    row.outstanding_payable !== undefined && row.outstanding_payable !== null
      ? toNumber(row.outstanding_payable, 0)
      : Number((totalCredit - totalDebit).toFixed(2));

  return {
    id: String(row.id),
    company_id: String(row.company_id),
    supplier_code: row.supplier_code,
    supplier_name: row.supplier_name,
    display_name: row.display_name || row.supplier_name,
    supplier_type: row.supplier_type,
    phone: row.phone || null,
    group_code: row.group_code || null,
    group_name: row.group_name || null,
    status: row.status,
    credit_limit: creditLimit,
    credit_days: parseInt(row.credit_days ?? 0, 10),
    total_debit: totalDebit,
    total_credit: totalCredit,
    outstanding_payable: outstandingPayable,
    balance_type: outstandingPayable > 0 ? 'payable' : outstandingPayable < 0 ? 'advance' : 'settled',
    available_credit:
      creditLimit > 0 ? Math.max(0, Number((creditLimit - outstandingPayable).toFixed(2))) : null,
  };
};

