/**
 * @fileoverview Customer Transactions (Ledger) Types & Constants (041_customer_transactions.sql)
 */

export const CUSTOMER_TRANSACTION_TYPES = Object.freeze({
  OPENING_BALANCE: 'opening_balance',
  SALE: 'sale',
  SALE_PAYMENT: 'sale_payment',
  RECEIPT: 'receipt',
  SALES_RETURN: 'sales_return',
  CREDIT_NOTE: 'credit_note',
  DEBIT_NOTE: 'debit_note',
  ADJUSTMENT: 'adjustment',
});

export const CUSTOMER_TRANSACTION_SORT_FIELDS = Object.freeze({
  ID: 'id',
  TRANSACTION_DATE: 'transaction_date',
  TRANSACTION_NO: 'transaction_no',
  TRANSACTION_TYPE: 'transaction_type',
  DEBIT_AMOUNT: 'debit_amount',
  CREDIT_AMOUNT: 'credit_amount',
  CREATED_AT: 'created_at',
});

