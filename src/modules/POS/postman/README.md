# POS, Billing, Sales Returns & Exchanges Postman Guide

Complete integration and testing guide for the **POS** domain (`src/modules/POS`) across all **11 PostgreSQL tables**:
- **POS Master & Sessions (`3`):** `pos_registers`, `pos_register_sessions`, `payment_methods`
- **Billing (`3`):** `sales`, `sales_items`, `sales_payments`
- **Returns (`3`):** `sales_returns`, `sales_return_items`, `sales_return_refunds`
- **Exchanges (`2`):** `sales_exchanges`, `sales_exchange_items`

*All endpoints are also mounted under `/api/v1/*` and `/api/pos/*`.*

## Files
- `pos.postman_collection.json`: Complete Postman v2.1 collection covering all **55 routes** across the 6 POS routers plus Authentication.
- `pos-api-docs.md`: Workflow, inventory/ledger integration, and endpoint reference.
- `README.md`: Quick-start instructions.

## Quick Start
1. Import `pos.postman_collection.json` into Postman.
2. Run **0. Authentication -> Login (Auto-Save JWT Token)** (`{{auth_token}}` is auto-captured).
3. Follow the workflow order:
   - Seed/create `Payment Methods` (`CASH`, `UPI`, `CARD`, `BANK`, `CREDIT`) -> Create `POS Register` -> Open `POS Session`
   - Lookup barcode/variant via `/api/sales/catalog/lookup` -> Create & post `Sale` (or `Held` bill -> `Resume` -> `Post`) with split payments (`Cash + UPI`)
   - Create `Sales Return` (`refund`, `customer_credit`, or `exchange`) -> Create `Sales Exchange` (covering extra payment, even exchange, and cheaper replacement refund/credit)
   - Review `/api/pos-sessions/:id/summary` and close session via `/api/pos-sessions/:id/close`.
