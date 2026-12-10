export const PURCHASE_PAYMENT_METHODS = Object.freeze({
  CASH: 'cash',
  UPI: 'upi',
  CARD: 'card',
  BANK_TRANSFER: 'bank_transfer',
  CHEQUE: 'cheque',
  OTHER: 'other',
});

export const PURCHASE_PAYMENT_STATUSES = Object.freeze({
  DRAFT: 'draft',
  POSTED: 'posted',
  CANCELLED: 'cancelled',
});

export const PURCHASE_PAYMENT_SORT_FIELDS = Object.freeze({
  ID: 'id',
  PAYMENT_DATE: 'payment_date',
  PAYMENT_NUMBER: 'payment_number',
  AMOUNT: 'amount',
  STATUS: 'status',
  CREATED_AT: 'created_at',
});
