# Stock Management API Documentation

HTTP reference for all **10 tables** in **Stock Management**:
- Base URLs: `/api/stock-*`, `/api/v1/stock-*`, `/api/stock-management/stock-*`
- Swagger UI: `http://localhost:5000/api/docs`

## Core Inventory Rules
- **No direct mutations on `stock_balances`**: All on-hand changes flow through `stock_movements` (`purchase_receipt`, `purchase_return`, `sale`, `sale_return`, `transfer_in`, `transfer_out`, `adjustment_in`, `adjustment_out`, `opening_stock`).
- **Atomic `FOR UPDATE` locking**: Every stock movement and reservation locks the `(company_id, stock_location_id, variant_id)` row in `stock_balances` to prevent race conditions and negative-stock overselling.
- **Generated columns**: `stock_balances.available_quantity = quantity_on_hand - quantity_reserved`, and `stock_count_items.variance_quantity = counted_quantity - system_quantity`.

## Endpoints Summary
1. **Stock Locations (`/api/stock-locations`)**: `GET /`, `GET /all`, `GET /stats`, `GET /branch/:branchId`, `POST /seed-defaults`, `GET /:id`, `POST /`, `PUT /:id`, `PATCH /:id/set-default`, `PATCH /:id/status`, `DELETE /:id`
2. **Stock Balances (`/api/stock-balances`)**: `GET /`, `GET /summary`, `GET /low-stock`, `GET /location/:locationId`, `GET /variant/:variantId`, `GET /:id`
3. **Stock Movements (`/api/stock-movements`)**: `GET /`, `GET /variant/:variantId`, `GET /:id`, `POST /`
4. **Stock Transfers (`/api/stock-transfers`)**: `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `POST /:id/ship`, `POST /:id/receive`, `POST /:id/cancel`, `DELETE /:id`
5. **Stock Adjustments (`/api/stock-adjustments`)**: `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `POST /:id/post`, `POST /:id/cancel`, `DELETE /:id`
6. **Stock Cycle Counts (`/api/stock-counts`)**: `GET /`, `GET /:id`, `POST /`, `PUT /:id`, `POST /:id/start`, `POST /:id/complete`, `POST /:id/post`, `POST /:id/cancel`, `DELETE /:id`
7. **Stock Reservations (`/api/stock-reservations`)**: `GET /`, `GET /:id`, `POST /`, `POST /:id/release`, `POST /:id/convert`, `POST /:id/expire`, `POST /:id/cancel`
