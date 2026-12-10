/**
 * @fileoverview Supplier Groups Types & Constants (044_supplier_groups.sql)
 */

export const SUPPLIER_GROUP_SORT_FIELDS = Object.freeze({
  ID: 'id',
  GROUP_CODE: 'group_code',
  GROUP_NAME: 'group_name',
  DEFAULT_CREDIT_LIMIT: 'default_credit_limit',
  DEFAULT_CREDIT_DAYS: 'default_credit_days',
  IS_ACTIVE: 'is_active',
  CREATED_AT: 'created_at',
});

export const DEFAULT_SUPPLIER_GROUPS = Object.freeze([
  {
    group_code: 'TEXTILE',
    group_name: 'Textile Wholesalers',
    description: 'Wholesale textile traders, saree depots, and ethnicwear bulk suppliers',
    default_credit_limit: 100000.0,
    default_credit_days: 30,
    is_active: true,
  },
  {
    group_code: 'GARMENT',
    group_name: 'Garment Manufacturers',
    description: 'Direct apparel factories, knitwear units, and stitching manufacturers',
    default_credit_limit: 200000.0,
    default_credit_days: 45,
    is_active: true,
  },
  {
    group_code: 'FABRIC',
    group_name: 'Fabric Suppliers',
    description: 'Silk, cotton, linen, chiffon, and handloom grey/dyed fabric mills',
    default_credit_limit: 150000.0,
    default_credit_days: 30,
    is_active: true,
  },
  {
    group_code: 'ACCESSORY',
    group_name: 'Accessories Suppliers',
    description: 'Dupattas, laces, borders, footwear, packaging, and trimming vendors',
    default_credit_limit: 50000.0,
    default_credit_days: 15,
    is_active: true,
  },
]);

