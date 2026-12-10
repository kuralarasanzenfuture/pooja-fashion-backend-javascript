export const PURCHASE_INVOICE_STATUSES = Object.freeze({
  DRAFT: 'draft',
  POSTED: 'posted',
  PARTIALLY_PAID: 'partially_paid',
  PAID: 'paid',
  CANCELLED: 'cancelled',
});

export const PURCHASE_INVOICE_SORT_FIELDS = Object.freeze({
  ID: 'id',
  INVOICE_DATE: 'invoice_date',
  DUE_DATE: 'due_date',
  INVOICE_NUMBER: 'invoice_number',
  STATUS: 'status',
  GRAND_TOTAL: 'grand_total',
  CREATED_AT: 'created_at',
});
