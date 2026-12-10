/**
 * @fileoverview Suppliers Types & Constants (045_suppliers.sql)
 */

export const SUPPLIER_TYPES = Object.freeze({
  INDIVIDUAL: 'individual',
  BUSINESS: 'business',
});

export const SUPPLIER_STATUSES = Object.freeze({
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  BLOCKED: 'blocked',
});

export const SUPPLIER_GST_TYPES = Object.freeze({
  REGULAR: 'regular',
  COMPOSITION: 'composition',
  UNREGISTERED: 'unregistered',
  CONSUMER: 'consumer',
  OTHER: 'other',
});

export const OPENING_BALANCE_TYPES = Object.freeze({
  PAYABLE: 'payable',
  ADVANCE: 'advance',
});

export const SUPPLIER_SORT_FIELDS = Object.freeze({
  ID: 'id',
  SUPPLIER_CODE: 'supplier_code',
  SUPPLIER_NAME: 'supplier_name',
  DISPLAY_NAME: 'display_name',
  SUPPLIER_TYPE: 'supplier_type',
  CREDIT_LIMIT: 'credit_limit',
  STATUS: 'status',
  OUTSTANDING_BALANCE: 'outstanding_balance',
  CREATED_AT: 'created_at',
});

