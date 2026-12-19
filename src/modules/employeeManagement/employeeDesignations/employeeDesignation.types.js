export const DESIGNATION_SORT_FIELDS = Object.freeze({
  ID: 'id',
  DESIGNATION_CODE: 'designation_code',
  DESIGNATION_NAME: 'designation_name',
  DEPARTMENT_ID: 'department_id',
  IS_ACTIVE: 'is_active',
  CREATED_AT: 'created_at',
});

export const DEFAULT_DESIGNATIONS = Object.freeze([
  {
    designation_code: 'MANAGER',
    designation_name: 'Store Manager',
    department_code: 'ADMIN',
    department_name: 'Administration',
    description: 'Overall showroom operations, staff scheduling, and approvals',
    is_active: true,
  },
  {
    designation_code: 'CASHIER',
    designation_name: 'Cashier',
    department_code: 'BILLING',
    department_name: 'Billing',
    description: 'POS counter checkout, split payments, and session cash reconciliation',
    is_active: true,
  },
  {
    designation_code: 'SALES-EXEC',
    designation_name: 'Sales Executive',
    department_code: 'SALES',
    department_name: 'Sales',
    description: 'Floor sales consultant helping customers across apparel sections',
    is_active: true,
  },
  {
    designation_code: 'STORE-KEEPER',
    designation_name: 'Store Keeper',
    department_code: 'INVENTORY',
    department_name: 'Inventory',
    description: 'GRN inspection, stock transfers, cycle counts, and barcode tagging',
    is_active: true,
  },
  {
    designation_code: 'ACCOUNTANT',
    designation_name: 'Accountant',
    department_code: 'ACCOUNTS',
    department_name: 'Accounts',
    description: 'GST filings, supplier payments, customer receivables, and ledgers',
    is_active: true,
  },
  {
    designation_code: 'SUPERVISOR',
    designation_name: 'Sales Supervisor',
    department_code: 'SALES',
    department_name: 'Sales',
    description: 'Leads showroom floor sales team, exchanges, and discount approvals',
    is_active: true,
  },
]);
