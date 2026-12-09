/**
 * @fileoverview Customer Addresses Types & Constants (038_customer_addresses.sql)
 */

export const CUSTOMER_ADDRESS_TYPES = Object.freeze({
  BILLING: 'billing',
  SHIPPING: 'shipping',
  BOTH: 'both',
});

export const CUSTOMER_ADDRESS_SORT_FIELDS = Object.freeze({
  ID: 'id',
  ADDRESS_TYPE: 'address_type',
  CITY: 'city',
  STATE: 'state',
  IS_DEFAULT_BILLING: 'is_default_billing',
  IS_DEFAULT_SHIPPING: 'is_default_shipping',
  CREATED_AT: 'created_at',
});

