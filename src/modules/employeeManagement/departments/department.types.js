export const DEPARTMENT_SORT_FIELDS = Object.freeze({
  ID: 'id',
  DEPARTMENT_CODE: 'department_code',
  DEPARTMENT_NAME: 'department_name',
  IS_ACTIVE: 'is_active',
  CREATED_AT: 'created_at',
});

export const DEFAULT_DEPARTMENTS = Object.freeze([
  {
    department_code: 'SALES',
    department_name: 'Sales',
    description: 'Showroom floor sales associates and customer assistance',
    is_active: true,
  },
  {
    department_code: 'BILLING',
    department_name: 'Billing',
    description: 'POS counters, checkout billing, refunds, and exchange settlement',
    is_active: true,
  },
  {
    department_code: 'INVENTORY',
    department_name: 'Inventory',
    description: 'Godown stock receiving, GRN verification, barcode tagging, and cycle counts',
    is_active: true,
  },
  {
    department_code: 'ACCOUNTS',
    department_name: 'Accounts',
    description: 'Supplier payables, customer receivables, GST compliance, and bookkeeping',
    is_active: true,
  },
  {
    department_code: 'ADMIN',
    department_name: 'Administration',
    description: 'Store leadership, branch management, and HR oversight',
    is_active: true,
  },
]);
