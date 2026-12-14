export const SALES_RETURN_REASONS = Object.freeze({
  DEFECTIVE: 'defective',
  WRONG_SIZE: 'wrong_size',
  WRONG_PRODUCT: 'wrong_product',
  CUSTOMER_CHANGED_MIND: 'customer_changed_mind',
  QUALITY_ISSUE: 'quality_issue',
  OTHER: 'other',
});

export const SALES_RETURN_SETTLEMENT_TYPES = Object.freeze({
  REFUND: 'refund',
  CUSTOMER_CREDIT: 'customer_credit',
  EXCHANGE: 'exchange',
});

export const SALES_RETURN_STATUSES = Object.freeze({
  DRAFT: 'draft',
  POSTED: 'posted',
  CANCELLED: 'cancelled',
});

export const STOCK_DISPOSITIONS = Object.freeze({
  RESALABLE: 'resalable',
  DAMAGED: 'damaged',
  QUARANTINE: 'quarantine',
  NO_RESTOCK: 'no_restock',
});

export const SALES_RETURN_SORT_FIELDS = Object.freeze({
  ID: 'id',
  RETURN_NUMBER: 'return_number',
  RETURN_DATE: 'return_date',
  STATUS: 'status',
  GRAND_TOTAL: 'grand_total',
  CREATED_AT: 'created_at',
});
