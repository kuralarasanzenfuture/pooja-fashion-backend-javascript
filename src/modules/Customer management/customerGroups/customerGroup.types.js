/**
 * @fileoverview Customer Groups Types & Constants (036_customer_groups.sql)
 */

export const CUSTOMER_GROUP_SORT_FIELDS = Object.freeze({
  ID: 'id',
  GROUP_CODE: 'group_code',
  GROUP_NAME: 'group_name',
  DEFAULT_CREDIT_LIMIT: 'default_credit_limit',
  DEFAULT_CREDIT_DAYS: 'default_credit_days',
  IS_ACTIVE: 'is_active',
  CREATED_AT: 'created_at',
});

export const DEFAULT_CUSTOMER_GROUPS = Object.freeze([
  {
    group_code: 'RETAIL',
    group_name: 'Retail Customer',
    description: 'Walk-in and regular retail garment buyers',
    default_credit_limit: 0.0,
    default_credit_days: 0,
    is_active: true,
  },
  {
    group_code: 'WHOLESALE',
    group_name: 'Wholesale Customer',
    description: 'B2B wholesale textile dealers and bulk buyers',
    default_credit_limit: 50000.0,
    default_credit_days: 30,
    is_active: true,
  },
  {
    group_code: 'VIP',
    group_name: 'VIP Customer',
    description: 'Preferred loyal customers with special credit privileges',
    default_credit_limit: 25000.0,
    default_credit_days: 15,
    is_active: true,
  },
]);

