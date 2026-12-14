export const PAYMENT_METHOD_TYPES = Object.freeze({
  CASH: 'cash',
  UPI: 'upi',
  CARD: 'card',
  BANK_TRANSFER: 'bank_transfer',
  CHEQUE: 'cheque',
  CUSTOMER_CREDIT: 'customer_credit',
  GIFT_CARD: 'gift_card',
  OTHER: 'other',
});

export const PAYMENT_METHOD_SORT_FIELDS = Object.freeze({
  ID: 'id',
  METHOD_CODE: 'method_code',
  METHOD_NAME: 'method_name',
  METHOD_TYPE: 'method_type',
  DISPLAY_ORDER: 'display_order',
  CREATED_AT: 'created_at',
});

export const DEFAULT_PAYMENT_METHODS = Object.freeze([
  {
    method_code: 'CASH',
    method_name: 'Cash',
    method_type: 'cash',
    requires_reference: false,
    display_order: 1,
  },
  {
    method_code: 'UPI',
    method_name: 'UPI Payment',
    method_type: 'upi',
    requires_reference: true,
    display_order: 2,
  },
  {
    method_code: 'CARD',
    method_name: 'Debit/Credit Card',
    method_type: 'card',
    requires_reference: true,
    display_order: 3,
  },
  {
    method_code: 'BANK',
    method_name: 'Bank Transfer',
    method_type: 'bank_transfer',
    requires_reference: true,
    display_order: 4,
  },
  {
    method_code: 'CREDIT',
    method_name: 'Customer Credit',
    method_type: 'customer_credit',
    requires_reference: false,
    display_order: 5,
  },
]);
