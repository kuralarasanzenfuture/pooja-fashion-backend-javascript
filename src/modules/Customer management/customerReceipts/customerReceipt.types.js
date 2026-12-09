/**
 * @fileoverview Customer Receipts Types & Constants (042_customer_receipts.sql)
 */

export const RECEIPT_PAYMENT_METHODS = Object.freeze({
  CASH: 'cash',
  UPI: 'upi',
  CARD: 'card',
  BANK_TRANSFER: 'bank_transfer',
  CHEQUE: 'cheque',
  NEFT: 'neft',
  RTGS: 'rtgs',
  IMPS: 'imps',
  WALLET: 'wallet',
  OTHER: 'other',
});

export const RECEIPT_STATUSES = Object.freeze({
  DRAFT: 'draft',
  POSTED: 'posted',
  CANCELLED: 'cancelled',
  REVERSED: 'reversed',
});

export const CUSTOMER_RECEIPT_SORT_FIELDS = Object.freeze({
  ID: 'id',
  RECEIPT_NO: 'receipt_no',
  RECEIPT_DATE: 'receipt_date',
  AMOUNT: 'amount',
  PAYMENT_METHOD: 'payment_method',
  STATUS: 'status',
  CREATED_AT: 'created_at',
});

