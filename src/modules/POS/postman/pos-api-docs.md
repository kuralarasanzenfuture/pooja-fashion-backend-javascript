# POS, Billing, Sales Returns & Exchanges API Reference

## Design & Transactional Guarantees
1. **Single Unified Billing Header (`sales`):** Handles POS bills (`sale_type = 'pos'`), regular invoices (`sale_type = 'invoice'`), and held bills (`status = 'held'`).
2. **Inventory Integration:** Reuses `stockPosting.engine.js` (`stock_balances` with `FOR UPDATE` row locks + immutable `stock_movements`):
   - Posting a `sale` deducts `quantity_out` (`movement_type = 'sale'`).
   - Posting a `sales_return` restocks `quantity_in` (`movement_type = 'sale_return'`) into the branch's main/return, `damaged`, or `quarantine` stock location (or skips restocking when `stock_disposition = 'no_restock'`).
   - Cancelling a posted sale restores stock (`movement_type = 'adjustment_in'`).
3. **Customer Ledger Integration (`customer_transactions`):** Reuses `postLedgerEntryInTransaction`:
   - Posting a bill for a registered customer records a `sale` debit (`grand_total`) and a `sale_payment` credit (`paid_amount`).
   - Collecting remaining due via `POST /sales/:id/payments` or `customer_receipts` records a `sale_payment` / `receipt` credit.
   - Posting a return records a `sales_return` credit (`grand_total`), plus an offset debit if cash/UPI refund is paid out immediately.
4. **Exchange Difference Handling (`sales_exchanges`):**
   - **Customer pays extra (`replacement > returned`):** Applies return credit toward the replacement sale and collects/tracks only the difference (`₹500` on a `₹3,500` vs `₹3,000` saree exchange).
   - **Same value (`replacement === returned`):** Zero net balance (`customer_difference = 0`).
   - **Cheaper replacement (`replacement < returned`):** Requires explicit settlement of the negative difference via `refunds[]` (`sales_return_refunds`) or `customer_credit` on a registered customer's ledger; never silently discards excess customer value.

## Base Route Prefixes
- `/api/pos-registers` (aliases: `/api/v1/pos-registers`, `/api/pos/pos-registers`)
- `/api/pos-sessions` (aliases: `/api/pos-register-sessions`, `/api/v1/pos-sessions`, `/api/pos/pos-sessions`)
- `/api/payment-methods` (aliases: `/api/v1/payment-methods`, `/api/pos/payment-methods`)
- `/api/sales` (aliases: `/api/v1/sales`, `/api/pos/sales`)
- `/api/sales-returns` (aliases: `/api/v1/sales-returns`, `/api/pos/sales-returns`)
- `/api/sales-exchanges` (aliases: `/api/v1/sales-exchanges`, `/api/pos/sales-exchanges`)
