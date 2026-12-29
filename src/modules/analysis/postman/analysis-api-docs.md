# Pooja Fashion ERP — Analytics API Documentation

Mounted prefixes: `/api/analysis/*`, `/api/analytics/*`, `/api/v1/analysis/*`, `/api/v1/analytics/*`  
Authentication: Bearer JWT required (`verifyToken`). Non-`SUPERADMIN` actors are restricted to their token `company_id` (`403` on cross-company query) and assigned `branch_id` if applicable.

---

## Common Query Parameters

| Parameter | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `company_id` | integer | Token company | Company scope (`SUPERADMIN` can query across companies) |
| `branch_id` | integer | Token branch / all | Optional branch scope |
| `days` | integer (`1..730`) | `30` | Lookback days when `from_date` is omitted |
| `from_date` | `YYYY-MM-DD` | `to_date - (days - 1)` | Start date (`<= to_date`) |
| `to_date` | `YYYY-MM-DD` | Local today | End date |
| `limit` | integer (`1..200`) | `20` | Row limit for top lists/scorecards |
| `page` | integer (`>=1`) | `1` | Pagination page |
| `search` | string | null | Search text |
| `timezone` | IANA TZ | `Asia/Kolkata` | Local timezone for date/hour extraction |

---

## 0. Analytics Hub
- `GET /api/analysis/catalog`: Returns `ANALYSIS_CATALOG` describing all 6 sections and 20 sub-endpoints.
- `GET /api/analysis/overview`: Parallel executive snapshot returning `{ period, sales, products, inventory, customers, suppliers, profit }`.

---

## 1. Sales Analytics (`/api/analysis/sales`)
- `GET /sales`: Full dashboard payload (`kpis` with current vs equivalent previous period growth, `trends`, zero-filled 24h `hourly` + 7d `weekdays` heatmap, `peak_hour`, `peak_weekday`, `channels`, `branches`, `registers`, `payment_mix`).
- `GET /sales/trends`: Focused period comparison + time-series (`granularity`: `day | week | month`, `sale_type`: `all | pos | invoice`).
- `GET /sales/peak-hours`: Hourly (`00:00`–`23:00`) and weekday (`Sun`–`Sat`) order & revenue heatmaps.
- `GET /sales/channels`: `pos` vs `invoice` share, registers, branches, and tender mix.

---

## 2. Product Analytics (`/api/analysis/products`)
- `GET /products`: Active product/variant/SKU counts, gross margin %, discount rate %, return rate %, ABC summary (`A` <= 80% cumulative net revenue, `B` <= 95%, `C` > 95%), top performers, apparel attributes (`categories`, `brands`, `colors`, `materials`), and return hotspots.
- `GET /products/abc`: Filterable Pareto ABC list (`abc_class`: `all | A | B | C`, `category_id`, `brand_id`, `color_id`, `material_id`).
- `GET /products/attributes`: Apparel mix across Categories, Brands, Colors (`hex_code`), and Materials.
- `GET /products/returns-discounts`: Return reasons (`return_reason`), `stock_disposition`, top returned SKUs, and discount tier margin comparison (`NO_DISCOUNT`, `UP_TO_10_PCT`, `11_TO_25_PCT`, `ABOVE_25_PCT`).

---

## 3. Inventory Analytics (`/api/analysis/inventory`)
- `GET /inventory`: Current cost/retail valuation, annualized turnover ratio (`(period_cogs * (365 / window_days)) / stock_cost_value`), days of inventory on hand, dead stock capital, `stock_health` (`out_of_stock`, `critical`, `low_stock`, `healthy`, `overstocked`), `stock_aging` (`0_30_DAYS`, `31_60_DAYS`, `61_90_DAYS`, `90_PLUS_DAYS`), `locations`, and `category_stock_value`.
- `GET /inventory/turnover`: Product turnover ratio, `sell_through_pct`, `daily_velocity`, and `days_of_cover`.
- `GET /inventory/health-aging`: Health buckets, warehouse/shop aging, and location utilization.

---

## 4. Customer Analytics (`/api/analysis/customers`)
- `GET /customers`: Total/active/individual/business counts, `repeat_purchase_rate_pct`, registered vs walk-in sales share, receivable & credit utilization %, RFM `segments` (`CHAMPIONS`, `LOYAL`, `REGULAR`, `AT_RISK`, `NO_PURCHASE`), `group_mix`, `monthly_acquisition`, and `top_customers`.
- `GET /customers/segments`: Detailed RFM segments & Retail/Wholesale group revenue share (`customer_group_id`, `customer_type`).
- `GET /customers/retention-risk`: Repeat/one-time retention stats, inactive churn-risk watchlist (`inactive_days`, default `60`), and over-credit-limit accounts.

---

## 5. Supplier Analytics (`/api/analysis/suppliers`)
- `GET /suppliers`: POs, net purchases, purchase return rate %, GRN acceptance vs rejection rate %, average delivery lead time (days), on-time delivery rate %, total AP payable, weighted `supplier_scorecard`, `group_distribution`, `monthly_spend_trend`, and `payables_aging`.
- `GET /suppliers/performance`: Weighted `vendor_score` (`45% acceptance_rate + 35% on_time_rate + 20% (100 - return_rate)`) per supplier.
- `GET /suppliers/spend-payables`: Monthly gross/net purchases vs supplier payments disbursed + unpaid invoice AP aging (`CURRENT_NOT_DUE`, `1_30_DAYS`, `31_60_DAYS`, `61_90_DAYS`, `90_PLUS_DAYS`).

---

## 6. Profit Analytics (`/api/analysis/profit`)
- `GET /profit`: Period-over-period comparison of `net_sales_revenue` (ex-GST after return deductions), `net_cogs`, `gross_profit`, `net_profit`, `discount_erosion_pct`, `gross_margin_pct`, `net_margin_pct`, `markup_pct`, `profit_trend`, `category_profitability`, `brand_profitability`, `branch_profitability`, `top_profit_products`, and `lowest_margin_products`.
- `GET /profit/margins`: Category, brand, and product margin/markup analytics.
- `GET /profit/trends-branches`: Monthly/daily profit margin trajectory (`granularity`: `day | month`) and branch profit contribution.
