export const PURCHASE_RETURN_SETTLEMENT_TYPES = Object.freeze({
  SUPPLIER_CREDIT: 'supplier_credit',
  REFUND: 'refund',
  REPLACEMENT: 'replacement',
});

export const PURCHASE_RETURN_STATUSES = Object.freeze({
  DRAFT: 'draft',
  POSTED: 'posted',
  CANCELLED: 'cancelled',
});

export const PURCHASE_RETURN_SORT_FIELDS = Object.freeze({
  ID: 'id',
  RETURN_DATE: 'return_date',
  RETURN_NUMBER: 'return_number',
  STATUS: 'status',
  GRAND_TOTAL: 'grand_total',
  CREATED_AT: 'created_at',
});
