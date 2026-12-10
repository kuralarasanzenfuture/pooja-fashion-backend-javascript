export const STOCK_TRANSFER_STATUSES = Object.freeze({
  DRAFT: 'draft',
  SHIPPED: 'shipped',
  PARTIALLY_RECEIVED: 'partially_received',
  RECEIVED: 'received',
  CANCELLED: 'cancelled',
});

export const STOCK_TRANSFER_SORT_FIELDS = Object.freeze({
  ID: 'id',
  TRANSFER_DATE: 'transfer_date',
  TRANSFER_NUMBER: 'transfer_number',
  STATUS: 'status',
  CREATED_AT: 'created_at',
});
