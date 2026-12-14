export const SALES_EXCHANGE_STATUSES = Object.freeze({
  DRAFT: 'draft',
  POSTED: 'posted',
  CANCELLED: 'cancelled',
});

export const EXCHANGE_DIFFERENCE_SETTLEMENTS = Object.freeze({
  AUTO: 'auto',
  REFUND: 'refund',
  CUSTOMER_CREDIT: 'customer_credit',
});

export const SALES_EXCHANGE_SORT_FIELDS = Object.freeze({
  ID: 'id',
  EXCHANGE_NUMBER: 'exchange_number',
  EXCHANGE_DATE: 'exchange_date',
  STATUS: 'status',
  RETURNED_AMOUNT: 'returned_amount',
  REPLACEMENT_AMOUNT: 'replacement_amount',
  CREATED_AT: 'created_at',
});
