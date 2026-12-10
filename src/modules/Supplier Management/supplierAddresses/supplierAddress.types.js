/**
 * @fileoverview Supplier Addresses Types & Constants (046_supplier_addresses.sql)
 */

export const SUPPLIER_ADDRESS_TYPES = Object.freeze({
  OFFICE: 'office',
  BILLING: 'billing',
  WAREHOUSE: 'warehouse',
  BOTH: 'both',
});

export const SUPPLIER_ADDRESS_SORT_FIELDS = Object.freeze({
  ID: 'id',
  ADDRESS_TYPE: 'address_type',
  CITY: 'city',
  STATE: 'state',
  IS_DEFAULT_BILLING: 'is_default_billing',
  IS_DEFAULT_SHIPPING: 'is_default_shipping',
  CREATED_AT: 'created_at',
});

