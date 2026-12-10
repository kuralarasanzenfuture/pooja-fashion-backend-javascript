export const STOCK_MOVEMENT_TYPES = Object.freeze({
  PURCHASE_RECEIPT: 'purchase_receipt',
  PURCHASE_RETURN: 'purchase_return',
  SALE: 'sale',
  SALE_RETURN: 'sale_return',
  TRANSFER_IN: 'transfer_in',
  TRANSFER_OUT: 'transfer_out',
  ADJUSTMENT_IN: 'adjustment_in',
  ADJUSTMENT_OUT: 'adjustment_out',
  OPENING_STOCK: 'opening_stock',
});

export const STOCK_MOVEMENT_SORT_FIELDS = Object.freeze({
  ID: 'id',
  MOVEMENT_DATE: 'movement_date',
  MOVEMENT_NUMBER: 'movement_number',
  MOVEMENT_TYPE: 'movement_type',
  QUANTITY_IN: 'quantity_in',
  QUANTITY_OUT: 'quantity_out',
  CREATED_AT: 'created_at',
});
