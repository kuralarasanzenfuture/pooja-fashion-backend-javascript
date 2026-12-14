# Dashboard Analytics API Documentation

## Endpoints
- `GET /api/dashboard` (or `GET /api/dashboard/overview`): Combined KPI cards + all 4 charts.
- `GET /api/dashboard/summary`: Sales KPIs only.
- `GET /api/dashboard/charts/daily-sales-trend`: Daily time series (contiguous dates via `generate_series`).
- `GET /api/dashboard/charts/monthly-sales-comparison`: Current year vs previous year (`Jan`–`Dec`).
- `GET /api/dashboard/charts/sales-by-payment-method`: Tender split across `payment_methods`.
- `GET /api/dashboard/charts/sales-by-category`: Category-wise sales totals (`categories` joined via `sales_items` & `products`).

## Query Parameters
- `company_id` / `branch_id` (optional tenant-scoped filters)
- `timezone` (default `Asia/Kolkata`)
- `as_of_date` (`YYYY-MM-DD`, defaults to today in `timezone`)
- `from_date` / `to_date` (`YYYY-MM-DD`, scopes period counts, returns, payment methods & categories)
- `days` (for daily sales trend, `1..366`, default `30`)
- `year` (for monthly comparison, e.g. `2026`)
- `include_empty` / `limit` (for category sales chart)

## KPI Definitions
- **Today / Yesterday / This Week / This Month / This Year Sales:** Sum of `sales.grand_total` where `status IN ('posted', 'partially_returned', 'returned')` in the requested timezone.
- **Sales Growth Percentage:** Percentage change comparing Today vs Yesterday (with `monthly_growth_percentage` comparing This Month vs Last Month).
- **Sales Return Amount:** Sum of `sales_returns.grand_total` where `status = 'posted'`.
- **Average Bill Value:** `total_sales_amount / total_invoices`.
- **Total Invoices:** Finalized bills count (`posted`, `partially_returned`, `returned`).
- **Pending Sales Invoices:** Count and due amount (`pending_sales_amount`) of finalized sales with `due_amount > 0`.
