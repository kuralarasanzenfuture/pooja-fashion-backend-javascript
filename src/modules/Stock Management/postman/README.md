# Stock Management Postman Collection & Integration Guide

Complete integration and API testing guide for the **Stock Management** domain across all 10 PostgreSQL tables (`stock_locations`, `stock_balances`, `stock_movements`, `stock_transfers`, `stock_transfer_items`, `stock_adjustments`, `stock_adjustment_items`, `stock_counts`, `stock_count_items`, `stock_reservations`).

*All Stock Management endpoints are also mounted under `/api/v1/*` and `/api/stock-management/*`.*

## Files
- `stock-management.postman_collection.json`: Complete Postman v2.1 collection covering all **50 routes** across all 7 Stock Management routers plus Auth token setup.
- `stock-management-api-docs.md`: Endpoint reference and inventory invariants.
- `README.md`: Setup guide.

## Quick Start
1. Import `stock-management.postman_collection.json` into Postman.
2. Run **0. Authentication -> Login (Auto-Save JWT Token)** (`{{auth_token}}` is auto-captured).
3. Run requests sequentially (`1. Stock Locations` -> `2.`..`7.`); created IDs (`location_id`, `to_location_id`, `transfer_id`, `adjustment_id`, `count_id`, `reservation_id`) auto-save to collection variables.
