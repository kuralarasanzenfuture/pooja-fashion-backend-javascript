# Supplier Management Postman Collection & Integration Guide

This directory contains testing and integration documentation for the **Supplier Management** domain across all 7 PostgreSQL tables (`044_supplier_groups.sql` through `050_supplier_transactions.sql`):

1. **Supplier Groups** (`/api/supplier-groups`) — Textile Wholesalers, Garment Manufacturers, Fabric Suppliers, Accessories Suppliers & default credit terms
2. **Suppliers Master** (`/api/suppliers`) — Unified supplier profiles, GSTIN/PAN validation, group credit inheritance, inline addresses/contacts/bank accounts & opening ledger posting
3. **Supplier Addresses** (`/api/supplier-addresses`) — Multiple office, billing, and warehouse addresses with default billing/shipping flags
4. **Supplier Contacts** (`/api/supplier-contacts`) — Multiple contact persons per supplier with atomic `is_primary` toggle
5. **Supplier Bank Accounts** (`/api/supplier-bank-accounts`) — Bank settlement & UPI details with IFSC validation and atomic `is_primary` toggle
6. **Supplier Documents** (`/api/supplier-documents`) — GST, PAN, agreement, and license file uploads/metadata with expiry tracking
7. **Supplier Ledger & Payables** (`/api/supplier-transactions`) — Immutable debit/credit Accounts Payable ledger (`Credit - Debit`), payment recording, running statement & reversal entries

*All Supplier Management endpoints are also mounted under `/api/v1/*` and `/api/supplier-management/*`.*

---

## Files
- `suppliers.postman_collection.json`: Complete Postman v2.1 collection covering **every endpoint (66 routes)** across all 7 tables plus Auth token setup and automatic variable chaining.
- `suppliers-api-docs.md`: Full endpoint-by-endpoint HTTP reference, request payloads, and Accounts Payable accounting rules.
- `README.md`: Quick-start guide for importing and running tests.

---

## Quick Start with Postman
1. Open **Postman** and click **Import**.
2. Select `suppliers.postman_collection.json`.
3. Verify the collection variables:
   - `base_url`: `http://localhost:5000`
   - `company_id`: `1`
   - `branch_id`: `1`
4. Run **0. Authentication -> Login (Auto-Save JWT Token)** with your user credentials (e.g. `identifier`: `"superadmin"`, `password`: `"SuperAdmin@123"`). The collection test script automatically saves `{{auth_token}}` for every protected request!
5. Run requests in order (`1. Supplier Groups` -> `2. Suppliers` -> `3.`..`7.`); created IDs (`group_id`, `supplier_id`, `address_id`, `contact_id`, `bank_account_id`, `document_id`, `transaction_id`) are automatically captured into collection variables.

---

## Interactive Swagger UI
- Open **http://localhost:5000/api/docs** in your browser once the server is running.

