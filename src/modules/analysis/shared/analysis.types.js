export const DEFAULT_ANALYSIS_TIMEZONE = 'Asia/Kolkata';
export const DEFAULT_ANALYSIS_DAYS = 30;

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

export const ANALYSIS_CATALOG = Object.freeze([
  {
    id: 'ana-sales',
    title: 'Sales Analytics',
    to: '/analysis/sales',
    endpoints: [
      { id: 'ana-sales-overview', title: 'Sales Analytics Dashboard', to: '/analysis/sales' },
      { id: 'ana-sales-trends', title: 'Sales Trends & Period Comparison', to: '/analysis/sales/trends' },
      { id: 'ana-sales-peak-hours', title: 'Peak Hours & Weekday Heatmap', to: '/analysis/sales/peak-hours' },
      { id: 'ana-sales-channels', title: 'Channels, Registers & Branches', to: '/analysis/sales/channels' },
    ],
  },
  {
    id: 'ana-products',
    title: 'Product Analytics',
    to: '/analysis/products',
    endpoints: [
      { id: 'ana-products-overview', title: 'Product Analytics Dashboard', to: '/analysis/products' },
      { id: 'ana-products-abc', title: 'ABC Pareto Classification', to: '/analysis/products/abc' },
      { id: 'ana-products-attributes', title: 'Category, Brand, Color & Material Mix', to: '/analysis/products/attributes' },
      { id: 'ana-products-returns-discounts', title: 'Return Reasons & Discount Impact', to: '/analysis/products/returns-discounts' },
    ],
  },
  {
    id: 'ana-inventory',
    title: 'Inventory Analytics',
    to: '/analysis/inventory',
    endpoints: [
      { id: 'ana-inventory-overview', title: 'Inventory Analytics Dashboard', to: '/analysis/inventory' },
      { id: 'ana-inventory-turnover', title: 'Turnover & Sell-Through Velocity', to: '/analysis/inventory/turnover' },
      { id: 'ana-inventory-health-aging', title: 'Stock Health, Aging & Location Utilization', to: '/analysis/inventory/health-aging' },
    ],
  },
  {
    id: 'ana-customers',
    title: 'Customer Analytics',
    to: '/analysis/customers',
    endpoints: [
      { id: 'ana-customers-overview', title: 'Customer Analytics Dashboard', to: '/analysis/customers' },
      { id: 'ana-customers-segments', title: 'RFM & Customer Group Segmentation', to: '/analysis/customers/segments' },
      { id: 'ana-customers-retention-risk', title: 'Retention, Dormancy & Credit Risk', to: '/analysis/customers/retention-risk' },
    ],
  },
  {
    id: 'ana-suppliers',
    title: 'Supplier Analytics',
    to: '/analysis/suppliers',
    endpoints: [
      { id: 'ana-suppliers-overview', title: 'Supplier Analytics Dashboard', to: '/analysis/suppliers' },
      { id: 'ana-suppliers-performance', title: 'Supplier Scorecard & Fulfillment Quality', to: '/analysis/suppliers/performance' },
      { id: 'ana-suppliers-spend-payables', title: 'Spend Trends & Payables Aging', to: '/analysis/suppliers/spend-payables' },
    ],
  },
  {
    id: 'ana-profit',
    title: 'Profit Analytics',
    to: '/analysis/profit',
    endpoints: [
      { id: 'ana-profit-overview', title: 'Profit Analytics Dashboard', to: '/analysis/profit' },
      { id: 'ana-profit-margins', title: 'Category, Brand & Product Margins', to: '/analysis/profit/margins' },
      { id: 'ana-profit-trends-branches', title: 'Profit Trends & Branch Contribution', to: '/analysis/profit/trends-branches' },
    ],
  },
]);
