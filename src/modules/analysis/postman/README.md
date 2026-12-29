# Pooja Fashion — Business Analytics Module (`src/modules/analysis`)

Modular backend analytics suite aligned with the **Analytics** navigation menu:

1. **Sales Analytics** (`/api/analysis/sales`) — KPI comparisons, trend series, 24h/weekday heatmaps, channel & branch mix
2. **Product Analytics** (`/api/analysis/products`) — ABC Pareto classification, apparel attribute mix (categories/brands/colors/materials), return hotspots & discount impact
3. **Inventory Analytics** (`/api/analysis/inventory`) — Annualized turnover, days of cover, stock health buckets, aging (0–30 / 31–60 / 61–90 / 90+), location utilization
4. **Customer Analytics** (`/api/analysis/customers`) — RFM segmentation, repeat buyer retention, acquisition trends, credit risk watchlist
5. **Supplier Analytics** (`/api/analysis/suppliers`) — Weighted 0–100 supplier scorecard, GRN acceptance & lead-time metrics, spend trends & AP aging
6. **Profit Analytics** (`/api/analysis/profit`) — Gross/net margin, markup %, discount erosion, category/brand/product & branch profitability

*(All endpoints are also reachable via `/api/analytics/*`, `/api/v1/analysis/*`, and `/api/v1/analytics/*`.)*

See [analysis-api-docs.md](./analysis-api-docs.md) and import [analysis.postman_collection.json](./analysis.postman_collection.json).
