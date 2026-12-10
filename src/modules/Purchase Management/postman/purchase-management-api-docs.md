# Purchase Management API Documentation

HTTP reference for all **10 tables** in **Purchase Management**:
- Base URLs: `/api/purchase-*`, `/api/goods-receipts`, `/api/v1/*`, `/api/purchase-management/*`
- Swagger UI: `http://localhost:5000/api/docs`

## End-to-End Business Rules
- **Purchase Orders (`/api/purchase-orders`)**: Manage vendor quotes, approvals, and receipt fulfillment (`ordered_quantity` vs `received_quantity`).
- **Goods Receipts (`/api/goods-receipts`)**: Tracks `received_quantity`, `accepted_quantity`, and `rejected_quantity` (`accepted + rejected <= received`). Posting updates `stock_balances` & `stock_movements` (`purchase_receipt`) atomically and updates linked PO progress.
- **Purchase Invoices (`/api/purchase-invoices`)**: Enforces unique `(company_id, supplier_id, supplier_invoice_number)` and posts a `purchase` credit entry to `supplier_transactions` on post.
- **Purchase Payments (`/api/purchase-payments`) & Allocations (`/api/purchase-payment-allocations`)**: Posts `payment` debit to `supplier_transactions` and distributes payments across invoices with `FOR UPDATE` row locking and automatic invoice status synchronization (`posted` -> `partially_paid` -> `paid`).
- **Purchase Returns (`/api/purchase-returns`)**: Validates returnable quantities against invoice lines, deducts stock via `stock_movements` (`purchase_return`), and posts `purchase_return` debit to `supplier_transactions`.
