export const STOCK_ADJUSTMENT_REASONS = Object.freeze({
  DAMAGED: 'damaged',
  MISSING: 'missing',
  EXCESS: 'excess',
  CORRECTION: 'correction',
  OTHER: 'other',
});

export const STOCK_ADJUSTMENT_STATUSES = Object.freeze({
  DRAFT: 'draft',
  POSTED: 'posted',
  CANCELLED: 'cancelled',
});

export const STOCK_ADJUSTMENT_ITEM_TYPES = Object.freeze({
  INCREASE: 'increase',
  DECREASE: 'decrease',
});

export const STOCK_ADJUSTMENT_SORT_FIELDS = Object.freeze({
  ID: 'id',
  ADJUSTMENT_DATE: 'adjustment_date',
  ADJUSTMENT_NUMBER: 'adjustment_number',
  ADJUSTMENT_REASON: 'adjustment_reason',
  STATUS: 'status',
  CREATED_AT: 'created_at',
});
