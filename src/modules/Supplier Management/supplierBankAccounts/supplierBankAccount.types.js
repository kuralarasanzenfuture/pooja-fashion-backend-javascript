/**
 * @fileoverview Supplier Bank Accounts Types & Constants (048_supplier_bank_accounts.sql)
 */

export const SUPPLIER_BANK_ACCOUNT_TYPES = Object.freeze({
  CURRENT: 'current',
  SAVINGS: 'savings',
  OTHER: 'other',
});

export const SUPPLIER_BANK_SORT_FIELDS = Object.freeze({
  ID: 'id',
  BANK_NAME: 'bank_name',
  ACCOUNT_TYPE: 'account_type',
  IS_PRIMARY: 'is_primary',
  IS_ACTIVE: 'is_active',
  CREATED_AT: 'created_at',
});

