export const PURCHASE_ORDER_STATUSES = Object.freeze({
  DRAFT: 'draft',
  SENT: 'sent',
  APPROVED: 'approved',
  PARTIALLY_RECEIVED: 'partially_received',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
});

export const PURCHASE_ORDER_SORT_FIELDS = Object.freeze({
  ID: 'id',
  ORDER_DATE: 'order_date',
  ORDER_NO: 'order_no',
  ORDER_STATUS: 'order_status',
  GRAND_TOTAL: 'grand_total',
  CREATED_AT: 'created_at',
});
