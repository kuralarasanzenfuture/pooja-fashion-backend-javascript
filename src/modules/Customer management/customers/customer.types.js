/**
 * @fileoverview Customers Types & Constants (037_customers.sql)
 */

export const CUSTOMER_TYPES = Object.freeze({
  INDIVIDUAL: 'individual',
  BUSINESS: 'business',
});

export const CUSTOMER_STATUSES = Object.freeze({
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  BLOCKED: 'blocked',
});

export const GST_REGISTRATION_TYPES = Object.freeze({
  UNREGISTERED: 'unregistered',
  REGULAR: 'regular',
  COMPOSITION: 'composition',
  CONSUMER: 'consumer',
  SEZ: 'sez',
  OTHER: 'other',
});

export const CUSTOMER_SORT_FIELDS = Object.freeze({
  ID: 'id',
  CUSTOMER_CODE: 'customer_code',
  DISPLAY_NAME: 'display_name',
  CUSTOMER_TYPE: 'customer_type',
  CREDIT_LIMIT: 'credit_limit',
  STATUS: 'status',
  OUTSTANDING_BALANCE: 'outstanding_balance',
  CREATED_AT: 'created_at',
});

