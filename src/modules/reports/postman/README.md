# Pooja Fashion — ERP Reports Module

Modular backend implementation covering all 7 ERP reporting groups (33 report endpoints + `/catalog` hub discovery):

1. **Sales Reports** (`/api/reports/sales/*`) — Daily, Monthly, Product, Category, Brand, Employee, Payment Method
2. **Purchase Reports** (`/api/reports/purchases/*`) — Summary, By Supplier, By Product, Purchase Returns
3. **Inventory Reports** (`/api/reports/inventory/*`) — Current Stock, Movement, Valuation, Low Stock, Dead Stock, Fast Moving, Slow Moving
4. **Customer Reports** (`/api/reports/customers/*`) — Customer Sales, Customer Due, Customer Statements
5. **Supplier Reports** (`/api/reports/suppliers/*`) — Supplier Purchases, Supplier Due, Supplier Statements
6. **Finance Reports** (`/api/reports/finance/*`) — Income, Expense, Cash, Bank, Profit & Loss
7. **Tax Reports** (`/api/reports/tax/*`) — Tax Summary, GST Sales (GSTR-1), GST Purchases (ITC), Tax Collection

## Quick Start in Postman

1. Import `reports.postman_collection.json`.
2. Run **0. Auth & Catalog -> Login (Auto-Save JWT Token)** to populate `{{auth_token}}`.
3. Update `company_id`, `branch_id`, `from_date`, `to_date`, `year`, and `timezone` collection variables if needed.
4. See [reports-api-docs.md](./reports-api-docs.md) for full query parameter references, response schemas, and financial formulas.
