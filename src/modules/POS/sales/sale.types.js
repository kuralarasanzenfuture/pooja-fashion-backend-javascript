export const SALE_TYPES = Object.freeze({
  POS: 'pos',
  INVOICE: 'invoice',
});

export const SALE_STATUSES = Object.freeze({
  DRAFT: 'draft',
  HELD: 'held',
  POSTED: 'posted',
  PARTIALLY_RETURNED: 'partially_returned',
  RETURNED: 'returned',
  CANCELLED: 'cancelled',
});

export const SALE_PAYMENT_STATUSES = Object.freeze({
  POSTED: 'posted',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
});

export const SALE_SORT_FIELDS = Object.freeze({
  ID: 'id',
  SALE_NUMBER: 'sale_number',
  INVOICE_NUMBER: 'invoice_number',
  SALE_DATE: 'sale_date',
  STATUS: 'status',
  GRAND_TOTAL: 'grand_total',
  DUE_AMOUNT: 'due_amount',
  CREATED_AT: 'created_at',
});
