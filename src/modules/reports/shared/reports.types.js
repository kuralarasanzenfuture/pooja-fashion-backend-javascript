export const DEFAULT_REPORT_TIMEZONE = 'Asia/Kolkata';

export const FINALIZED_SALE_STATUSES = Object.freeze([
  'posted',
  'partially_returned',
  'returned',
]);

export const FINALIZED_PURCHASE_INVOICE_STATUSES = Object.freeze([
  'posted',
  'partially_paid',
  'paid',
]);

export const FINALIZED_PURCHASE_ORDER_STATUSES = Object.freeze([
  'sent',
  'approved',
  'partially_received',
  'completed',
]);

export const REPORT_CATALOG = Object.freeze([
  {
    id: 'rep-sales',
    title: 'Sales Reports',
    children: [
      { id: 'rep-sales-daily', title: 'Daily Sales', to: '/reports/sales/daily' },
      { id: 'rep-sales-monthly', title: 'Monthly Sales', to: '/reports/sales/monthly' },
      { id: 'rep-sales-product', title: 'Sales by Product', to: '/reports/sales/product' },
      { id: 'rep-sales-category', title: 'Sales by Category', to: '/reports/sales/category' },
      { id: 'rep-sales-brand', title: 'Sales by Brand', to: '/reports/sales/brand' },
      { id: 'rep-sales-employee', title: 'Sales by Employee', to: '/reports/sales/employee' },
      { id: 'rep-sales-payment', title: 'Sales by Payment Method', to: '/reports/sales/payment' },
    ],
  },
  {
    id: 'rep-purchases',
    title: 'Purchase Reports',
    children: [
      { id: 'rep-pur-summary', title: 'Purchase Summary', to: '/reports/purchases/summary' },
      { id: 'rep-pur-supplier', title: 'Purchase by Supplier', to: '/reports/purchases/supplier' },
      { id: 'rep-pur-product', title: 'Purchase by Product', to: '/reports/purchases/product' },
      { id: 'rep-pur-returns', title: 'Purchase Returns', to: '/reports/purchases/returns' },
    ],
  },
  {
    id: 'rep-inventory',
    title: 'Inventory Reports',
    children: [
      { id: 'rep-inv-current', title: 'Current Stock', to: '/reports/inventory/current' },
      { id: 'rep-inv-movement', title: 'Stock Movement', to: '/reports/inventory/movement' },
      { id: 'rep-inv-valuation', title: 'Stock Valuation', to: '/reports/inventory/valuation' },
      { id: 'rep-inv-low', title: 'Low Stock', to: '/reports/inventory/low' },
      { id: 'rep-inv-dead', title: 'Dead Stock', to: '/reports/inventory/dead' },
      { id: 'rep-inv-fast', title: 'Fast Moving Products', to: '/reports/inventory/fast' },
      { id: 'rep-inv-slow', title: 'Slow Moving Products', to: '/reports/inventory/slow' },
    ],
  },
  {
    id: 'rep-customers',
    title: 'Customer Reports',
    children: [
      { id: 'rep-cust-sales', title: 'Customer Sales', to: '/reports/customers/sales' },
      { id: 'rep-cust-due', title: 'Customer Due', to: '/reports/customers/due' },
      { id: 'rep-cust-statements', title: 'Customer Statements', to: '/reports/customers/statements' },
    ],
  },
  {
    id: 'rep-suppliers',
    title: 'Supplier Reports',
    children: [
      { id: 'rep-sup-purchases', title: 'Supplier Purchases', to: '/reports/suppliers/purchases' },
      { id: 'rep-sup-due', title: 'Supplier Due', to: '/reports/suppliers/due' },
      { id: 'rep-sup-statements', title: 'Supplier Statements', to: '/reports/suppliers/statements' },
    ],
  },
  {
    id: 'rep-finance',
    title: 'Finance Reports',
    children: [
      { id: 'rep-fin-income', title: 'Income Report', to: '/reports/finance/income' },
      { id: 'rep-fin-expense', title: 'Expense Report', to: '/reports/finance/expense' },
      { id: 'rep-fin-cash', title: 'Cash Report', to: '/reports/finance/cash' },
      { id: 'rep-fin-bank', title: 'Bank Report', to: '/reports/finance/bank' },
      { id: 'rep-fin-pl', title: 'Profit & Loss', to: '/reports/finance/pl' },
    ],
  },
  {
    id: 'rep-tax',
    title: 'Tax Reports',
    children: [
      { id: 'rep-tax-summary', title: 'Tax Summary', to: '/reports/tax/summary' },
      { id: 'rep-tax-gst-sales', title: 'GST Sales', to: '/reports/tax/gst-sales' },
      { id: 'rep-tax-gst-purchases', title: 'GST Purchases', to: '/reports/tax/gst-purchases' },
      { id: 'rep-tax-collection', title: 'Tax Collection', to: '/reports/tax/collection' },
    ],
  },
]);
