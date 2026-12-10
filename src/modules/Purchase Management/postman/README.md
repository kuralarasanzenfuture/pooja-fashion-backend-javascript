# Purchase Management Postman Collection & Integration Guide

Complete integration and API testing guide for the **Purchase Management** domain across all 10 PostgreSQL tables (`purchase_orders`, `purchase_order_items`, `goods_receipts`, `goods_receipt_items`, `purchase_invoices`, `purchase_invoice_items`, `purchase_payments`, `purchase_payment_allocations`, `purchase_returns`, `purchase_return_items`).

*All Purchase Management endpoints are also mounted under `/api/v1/*` and `/api/purchase-management/*`.*

## Files
- `purchase-management.postman_collection.json`: Complete Postman v2.1 collection covering all **51 routes** across all 6 Purchase Management routers plus Auth token setup.
- `purchase-management-api-docs.md`: Endpoint reference and stock/ledger integration rules.
- `README.md`: Setup guide.

## Quick Start
1. Import `purchase-management.postman_collection.json` into Postman.
2. Run **0. Authentication -> Login (Auto-Save JWT Token)** (`{{auth_token}}` is auto-captured).
3. Run requests sequentially (`1. Purchase Orders` -> `2. Goods Receipts` -> `3. Purchase Invoices` -> `4. Purchase Payments` -> `5. Payment Allocations` -> `6. Purchase Returns`).
