# Customer Management Postman Collection & Integration Guide

This directory contains testing and integration documentation for the **Customer Management** domain across all 8 PostgreSQL tables (`036_customer_groups.sql` through `043_customer_receipt_allocations.sql`):

1. **Customer Groups** (`/api/customer-groups`) — Retail, Wholesale, VIP tiers & default credit terms
2. **Customers Master** (`/api/customers`) — Unified customer profiles, GSTIN/PAN validation & real-time balances
3. **Customer Addresses** (`/api/customer-addresses`) — Multiple billing & shipping addresses with default flags
4. **Customer Contacts** (`/api/customer-contacts`) — Multiple contact persons per business/VIP customer
5. **Customer Documents** (`/api/customer-documents`) — KYC / GST / PAN file uploads & storage metadata
6. **Customer Ledger & Statements** (`/api/customer-transactions`) — Immutable debit/credit ledger, running statement & outstanding report
7. **Customer Receipts** (`/api/customer-receipts`) — Payment collection, posting & ledger reversal/cancellation
8. **Customer Receipt Allocations** (`/api/customer-receipt-allocations`) — Invoice payment distribution with row locking

*All Customer Management endpoints are also mounted under `/api/v1/*` and `/api/customer-management/*`.*

---

## Files
- `customer-management.postman_collection.json`: Complete Postman v2.1 collection covering **every endpoint** across all 8 tables plus Auth token setup and automatic variable chaining.
- `customer-management-api-docs.md`: Full endpoint-by-endpoint HTTP reference, request payloads, and accounting rules.
- `README.md`: Quick-start guide for importing and running tests.

---

## Quick Start with Postman
1. Open **Postman** and click **Import**.
2. Select `customer-management.postman_collection.json`.
3. Verify the collection variable:
   - `base_url`: `http://localhost:5000`
4. Run **0. Authentication -> Login (Auto-Save JWT Token)** with your user credentials (e.g. `identifier`: `"superadmin"`, `password`: `"SuperAdmin@123"`). The collection test script automatically saves `{{auth_token}}` for every protected request!
5. Run requests in order (`1. Customer Groups` -> `2. Customers` -> `3.`..`8.`); created IDs (`group_id`, `customer_id`, `address_id`, `contact_id`, `document_id`, `transaction_id`, `receipt_id`, `allocation_id`) are automatically captured into collection variables.

---

## Interactive Swagger UI
- Open **http://localhost:5000/api/docs** in your browser once the server is running.

