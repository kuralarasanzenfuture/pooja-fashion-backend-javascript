export const STOCK_RESERVATION_STATUSES = Object.freeze({
  ACTIVE: 'active',
  RELEASED: 'released',
  CONVERTED: 'converted',
  EXPIRED: 'expired',
  CANCELLED: 'cancelled',
});

export const STOCK_RESERVATION_SORT_FIELDS = Object.freeze({
  ID: 'id',
  RESERVATION_NUMBER: 'reservation_number',
  RESERVED_QUANTITY: 'reserved_quantity',
  STATUS: 'status',
  EXPIRES_AT: 'expires_at',
  CREATED_AT: 'created_at',
});
