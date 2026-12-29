# Pooja Fashion ERP — Reports API Documentation

Base URL prefix: `/api/reports` (v1 alias `/api/v1/reports`)  
Authentication: Required (`Authorization: Bearer <token>`) on every endpoint.  
Multi-tenancy: Non-`SUPERADMIN` actors are locked to their JWT `company_id` (and JWT `branch_id` if bound unless overridden cleanly within scope); `SUPERADMIN` may pass `?company_id=` and `?branch_id=`.

---

## Common Query Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `company_id` | integer | Token company | Tenant scope (`SUPERADMIN` only for cross-company queries) |
| `branch_id` | integer | Token branch / all | Optional branch filter |
| `from_date` | `YYYY-MM-DD` | null | Start local date (must be `<= to_date`) |
| `to_date` | `YYYY-MM-DD` | null | End local date |
| `timezone` | IANA string | `Asia/Kolkata` | Local timezone used for date/month grouping |
| `search` | string | null | Search text (product/customer/supplier/voucher/location depending on report) |
| `page` | integer | `1` | Pagination page (`>= 1`) |
| `limit` | integer | `50` | Page size (`1`..`200`) |
| `sort_order` | `asc\|desc` | endpoint default | Sort direction (`sortOrder` also accepted) |

---

## 0. Reports Hub

- `GET /api/reports/catalog`: Returns `REPORT_CATALOG` listing all 7 categories and 33 endpoint definitions for frontend navigation and discovery.

---

## 1. Sales Reports (`/api/reports/sales/*`)

Queries finalized sales (`status IN ('posted', 'partially_returned', 'returned')` on `sales`) and posted returns (`sales_returns.status = 'posted'`).

| Endpoint | Extra Query Params | Response Keys |
| :--- | :--- | :--- |
| `GET /sales/daily` | `from_date`, `to_date`, `timezone` | `summary` (`total_days`, `total_invoices`, `total_gross_sales`, `total_returns_amount`, `total_net_sales`, `average_daily_sales`), `items[]`, `meta` |
| `GET /sales/monthly` | `year` (`2000-2100`), `from_date`, `to_date` | `summary` (`total_months`, `total_invoices`, `total_gross_sales`, `total_returns_amount`, `total_net_sales`), `items[]` (`month_key`, `month_label`, ...) |
| `GET /sales/product` | `category_id`, `brand_id`, `product_id`, `search` | `summary` (`total_products`, `total_quantity_sold`, `total_returned_quantity`, `total_sales`, `total_cost`, `total_gross_profit`), `items[]` (incl. `share_percentage`), `meta` |
| `GET /sales/category` | `category_id`, `search` | `summary` (`total_groups`, `total_quantity_sold`, `total_sales`, `total_gross_profit`), `items[]` |
| `GET /sales/brand` | `brand_id`, `search` | `summary`, `items[]` |
| `GET /sales/employee` | `user_id`, `search` | `summary` (`total_employees`, `total_invoices`, `total_sales`, `total_paid_amount`), `items[]` (`average_bill_value`, `share_percentage`) |
| `GET /sales/payment` | `payment_method_id` | `summary` (`total_methods`, `total_transactions`, `total_collected`, `total_refunded`, `total_net_amount`), `items[]` |

---

## 2. Purchase Reports (`/api/reports/purchases/*`)

Queries `purchase_orders`, `goods_receipts`, `purchase_invoices` (`status IN ('posted', 'partially_paid', 'paid')`), `purchase_payments`, and `purchase_returns`.

| Endpoint | Extra Query Params | Response Keys |
| :--- | :--- | :--- |
| `GET /purchases/summary` | Standard date/scope params | `summary` (`total_po_count`, `grn_count`, `total_invoices`, `gross_purchases`, `returns_amount`, `net_purchases`, `total_paid`, `outstanding_payable`), `items[]`, `meta` |
| `GET /purchases/supplier` | `supplier_id`, `search` | `summary` (`total_suppliers`, `total_gross_purchases`, `total_returns_amount`, `total_net_purchases`, `total_paid_amount`), `items[]`, `meta` |
| `GET /purchases/product` | `product_id`, `category_id`, `search` | `summary` (`total_products`, `total_quantity`, `total_taxable`, `total_tax`, `total_amount`), `items[]`, `meta` |
| `GET /purchases/returns` | `supplier_id`, `status` (`draft\|posted\|cancelled`), `settlement_type` (`supplier_credit\|refund\|replacement`) | `summary` (`total_returns`, `total_subtotal`, `total_tax_amount`, `total_returns_amount`), `items[]`, `meta` |

---

## 3. Inventory Reports (`/api/reports/inventory/*`)

Queries `stock_balances`, `stock_movements`, `stock_locations`, active `RETAIL` entries in `product_prices`, and recent sales velocity from `sales_items`.

| Endpoint | Extra Query Params | Response Keys |
| :--- | :--- | :--- |
| `GET /inventory/current` | `stock_location_id`, `category_id`, `brand_id`, `product_id`, `include_zero` | `summary` (`total_records`, `total_on_hand`, `total_reserved`, `total_available`, `total_stock_value`), `items[]`, `meta` |
| `GET /inventory/movement` | `stock_location_id`, `product_id`, `variant_id`, `movement_type` | `summary` (`total_movements`, `total_quantity_in`, `total_quantity_out`, `net_quantity_change`, `breakdown_by_type[]`), `items[]`, `meta` |
| `GET /inventory/valuation` | `stock_location_id`, `category_id`, `brand_id`, `group_by` (`product\|variant\|category\|location`) | `summary` (`group_by`, `total_cost_value`, `total_retail_value`, `potential_margin`, `potential_margin_percentage`), `items[]`, `meta` |
| `GET /inventory/low` | `stock_location_id`, `category_id`, `brand_id`, `threshold` (default `10`) | `summary` (`threshold`, `total_low_stock_variants`, `out_of_stock_count`, `low_stock_count`), `items[]` (`stock_status`: `out_of_stock\|critical\|low`), `meta` |
| `GET /inventory/dead` | `dead_days` (default `90`), `category_id`, `brand_id` | `summary` (`lookback_days`, `total_dead_variants`, `total_dead_quantity`, `total_tied_up_capital`), `items[]`, `meta` |
| `GET /inventory/fast` | `days` (default `30`), `from_date`, `to_date`, `category_id`, `brand_id` | `summary` (`mode: 'fast'`, `period_days`, `total_products`, `total_quantity_sold`, `total_revenue`, `total_stock_value`), `items[]` (`velocity_per_day`, `estimated_days_of_stock`), `meta` |
| `GET /inventory/slow` | `days` (default `30`), `slow_threshold` (default `5`), `include_zero_sales` (default `true`) | `summary` (`mode: 'slow'`, ...), `items[]`, `meta` |

---

## 4. Customer Reports (`/api/reports/customers/*`)

Queries `customers`, `customer_groups`, `sales`, `sales_returns`, and `customer_transactions`.

| Endpoint | Extra Query Params | Response Keys |
| :--- | :--- | :--- |
| `GET /customers/sales` | `customer_id`, `from_date`, `to_date`, `search` | `summary` (`total_customers`, `total_invoices`, `total_gross_sales`, `total_returns_amount`, `total_net_sales`, `total_due_amount`), `items[]` (`average_bill_value`), `meta` |
| `GET /customers/due` | `customer_group_id`, `include_zero` (default `false`), `search` | `summary` (`total_customers`, `total_debits`, `total_credits`, `total_receivable`), `items[]` (`balance_due`, `over_credit_limit`), `meta` |
| `GET /customers/statements` | `customer_id`, `transaction_type`, `from_date`, `to_date` | If `customer_id` passed (throws `404` if missing): `{ customer, summary: { opening_balance, total_debits, total_credits, closing_balance, entry_count }, items[] }`. Without `customer_id`: paginated directory ledger (`summary`, `items[]`, `meta`). |

---

## 5. Supplier Reports (`/api/reports/suppliers/*`)

Queries `suppliers`, `supplier_groups`, `purchase_orders`, `purchase_invoices`, `purchase_returns`, and `supplier_transactions`.

| Endpoint | Extra Query Params | Response Keys |
| :--- | :--- | :--- |
| `GET /suppliers/purchases` | `supplier_id`, `from_date`, `to_date`, `search` | `summary` (`total_suppliers`, `total_invoices`, `total_gross_purchases`, `total_returns_amount`, `total_net_purchases`), `items[]`, `meta` |
| `GET /suppliers/due` | `supplier_group_id`, `include_zero` (default `false`), `search` | `summary` (`total_suppliers`, `total_billed`, `total_settled`, `total_payable`), `items[]` (`balance_payable`, `over_credit_limit`), `meta` |
| `GET /suppliers/statements` | `supplier_id`, `transaction_type`, `from_date`, `to_date` | If `supplier_id` passed (throws `404` if missing): `{ supplier, summary: { opening_balance, total_credits, total_debits, closing_balance, entry_count }, items[] }`. Without `supplier_id`: paginated directory ledger (`summary`, `items[]`, `meta`). |

---

## 6. Finance Reports (`/api/reports/finance/*`)

Derived strictly from verified operational tables (`sales`, `sales_items`, `sales_payments`, `sales_returns`, `sales_return_items`, `sales_return_refunds`, `payment_methods`, `pos_register_sessions`, `pos_registers`, `purchase_invoices`, `purchase_payments`, `purchase_returns`, `customer_receipts`, `company_banks`, `banks`, `employees`, `employee_salary_history`). Standalone `expenses` / `cash_transactions` / `bank_transactions` tables do not exist in schema.

| Endpoint | Extra Query Params | Formulas / Response Keys |
| :--- | :--- | :--- |
| `GET /finance/income` | Standard date/scope params | `net_billed_income = gross_sales_billed - sales_returns_amount`; `total_collections = pos_payment_collections + customer_receipt_collections`; `net_cash_collected = total_collections - sales_returns_amount`. Returns `summary`, `items[]`, `meta`. |
| `GET /finance/expense` | Standard date/scope params | `net_purchases_cost = total_purchases_billed - purchase_returns_credit`; `total_recorded_outflows = supplier_payments_disbursed + active_monthly_payroll_net`. Returns `summary`, `items[]`, `meta`. |
| `GET /finance/cash` | `pos_register_id`, date/scope params | `net_cash_flow = (cash_sales_inflow + cash_receipts_inflow) - (cash_refunds_outflow + cash_supplier_outflow)`. Returns `summary`, `register_sessions[]`, `items[]`, `meta`. |
| `GET /finance/bank` | `bank_account_id`, date/scope params | Aggregates non-cash tenders (`upi`, `card`, `bank_transfer`, `cheque`, etc.) alongside `company_banks`. Returns `summary`, `accounts[]`, `items[]`, `meta`. |
| `GET /finance/pl` | Standard date/scope params | `net_sales_revenue = sales_taxable_revenue - returns_taxable`; `net_cogs = max(0, gross_cogs - returned_cogs)`; `gross_profit = net_sales_revenue - net_cogs`; `net_profit = gross_profit - direct_operating_expenses`. Returns `summary`, `monthly_trend[]`. |

---

## 7. Tax Reports (`/api/reports/tax/*`)

| Endpoint | Extra Query Params | Formulas / Response Keys |
| :--- | :--- | :--- |
| `GET /tax/summary` | Standard date/scope params | `net_output_tax = gross_output_tax - sales_return_tax`; `net_input_credit = gross_input_tax - purchase_return_tax`; `net_gst_payable = net_output_tax - net_input_credit`; `tax_position = net_gst_payable >= 0 ? 'PAYABLE' : 'INPUT_CREDIT_CARRYFORWARD'`. Returns `summary`, `slabs[]`. |
| `GET /tax/gst-sales` | `supply_type` (`all\|B2B\|B2C`), `customer_id`, date/scope params | GSTR-1 invoice register classifying invoices with customer GSTIN as `B2B` and unregistered/walk-in as `B2C`. Returns `summary`, `items[]`, `meta`. |
| `GET /tax/gst-purchases` | `supply_type` (`all\|B2B\|B2C`), `supplier_id`, date/scope params | GSTR-2/3B supplier invoice ITC register. Returns `summary`, `items[]`, `meta`. |
| `GET /tax/collection` | Standard date/scope params | Slab-wise and daily output GST breakdown (`summary`, `slabs[]`, `daily_collection[]`, `meta`). |
