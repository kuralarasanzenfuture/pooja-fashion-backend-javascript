# Customer Management API Documentation

Complete HTTP reference for all **8 tables** (`036_customer_groups.sql` – `043_customer_receipt_allocations.sql`) in the **Customer Management** module.

Interactive Swagger URL: **http://localhost:5000/api/docs**  
Base URLs:
- `/api/customer-*`
- `/api/v1/customer-*`
- `/api/customer-management/customer-*`

*Authentication: Every Customer Management endpoint requires `Authorization: Bearer <token>`.*

---

## Key Business & Accounting Rules
- **No mutable `current_balance` column**: `total_debit`, `total_credit`, and `outstanding_balance` (`SUM(debit_amount - credit_amount)`) are always calculated live from `customer_transactions`. A negative balance indicates an advance/credit held by the customer.
- **Ledger XOR invariant**: Every `customer_transactions` row must have either `debit_amount > 0 AND credit_amount = 0` or `credit_amount > 0 AND debit_amount = 0`.
- **Immutable posted entries**: Posted `customer_transactions` and `customer_receipts` cannot be edited or deleted. Use `POST /api/customer-transactions/:id/reverse` or `POST /api/customer-receipts/:id/cancel` to record offsetting reversals.
- **Row-locked allocations**: Allocating receipts locks the `customer_receipts` row (`FOR UPDATE`) and checks cumulative allocations against `receipt.amount` (and invoice due when the `sales` table exists).

---

# SECTION 1: Customer Groups (`/api/customer-groups`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/customer-groups` | List customer groups with search & pagination |
| `GET` | `/api/customer-groups/all` | Unpaginated dropdown list |
| `GET` | `/api/customer-groups/stats` | Group counts and max credit limit |
| `GET` | `/api/customer-groups/check-code?group_code=VIP` | Check code availability |
| `GET` | `/api/customer-groups/company/:companyId` | List groups for a company |
| `GET` | `/api/customer-groups/:id` | Get group by ID |
| `POST` | `/api/customer-groups/seed-defaults` | Seed `RETAIL`, `WHOLESALE`, `VIP` |
| `POST` | `/api/customer-groups` | Create custom group (auto-derives code if omitted) |
| `PUT` | `/api/customer-groups/:id` | Update group details |
| `PATCH` | `/api/customer-groups/:id/status` | Activate / deactivate group |
| `DELETE` | `/api/customer-groups/:id` | Delete group (blocked if customers belong to it) |

---

# SECTION 2: Customers Master (`/api/customers`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/customers` | Paginated search with live `total_debit`, `total_credit`, `outstanding_balance` |
| `GET` | `/api/customers/all` | Unpaginated active/filtered selector list |
| `GET` | `/api/customers/stats` | Customer breakdown + total outstanding receivables |
| `GET` | `/api/customers/outstanding` | Real-time customer outstanding balance report |
| `GET` | `/api/customers/check-code?customer_code=CUS-0001` | Check code availability |
| `GET` | `/api/customers/company/:companyId` | Customers by company ID |
| `GET` | `/api/customers/code/:customerCode` | Lookup by code |
| `GET` | `/api/customers/:id/summary` | Full profile including addresses, contacts, documents & balance |
| `GET` | `/api/customers/:id` | Get single customer |
| `POST` | `/api/customers` | Create customer (inherits group credit terms, optional inline `addresses` & `contacts`) |
| `PUT` | `/api/customers/:id` | Update customer details |
| `PATCH` | `/api/customers/:id/status` | Set status (`active`, `inactive`, `blocked`) |
| `DELETE` | `/api/customers/:id` | Delete unlinked customer |

---

# SECTION 3: Customer Addresses (`/api/customer-addresses`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/customer-addresses` | List addresses with filters & pagination |
| `GET` | `/api/customer-addresses/customer/:customerId` | All addresses for a customer |
| `GET` | `/api/customer-addresses/:id` | Get address by ID |
| `POST` | `/api/customer-addresses` | Create address (atomically switches default billing/shipping) |
| `PUT` | `/api/customer-addresses/:id` | Update address |
| `PATCH` | `/api/customer-addresses/:id/default-billing` | Set default billing address |
| `PATCH` | `/api/customer-addresses/:id/default-shipping` | Set default shipping address |
| `PATCH` | `/api/customer-addresses/:id/status` | Activate / deactivate address |
| `DELETE` | `/api/customer-addresses/:id` | Delete address |

---

# SECTION 4: Customer Contacts (`/api/customer-contacts`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/customer-contacts` | List contact persons |
| `GET` | `/api/customer-contacts/customer/:customerId` | All contact persons for a customer |
| `GET` | `/api/customer-contacts/:id` | Get contact by ID |
| `POST` | `/api/customer-contacts` | Create contact (atomically switches `is_primary`) |
| `PUT` | `/api/customer-contacts/:id` | Update contact |
| `PATCH` | `/api/customer-contacts/:id/set-primary` | Mark contact as primary |
| `PATCH` | `/api/customer-contacts/:id/status` | Activate / deactivate contact |
| `DELETE` | `/api/customer-contacts/:id` | Delete contact |

---

# SECTION 5: Customer Documents (`/api/customer-documents`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/customer-documents` | List document metadata |
| `GET` | `/api/customer-documents/customer/:customerId` | All documents for a customer |
| `GET` | `/api/customer-documents/:id` | Get document metadata by ID |
| `POST` | `/api/customer-documents` | Upload file (`multipart/form-data`) OR save storage metadata JSON |
| `PUT` | `/api/customer-documents/:id` | Update metadata |
| `DELETE` | `/api/customer-documents/:id` | Delete record and local uploaded file |

---

# SECTION 6: Customer Ledger & Statements (`/api/customer-transactions`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/customer-transactions` | Paginated ledger entries (`from_date`, `to_date`, `transaction_type`, `search`) |
| `GET` | `/api/customer-transactions/outstanding` | Real-time shop outstanding receivables report |
| `GET` | `/api/customer-transactions/statement/:customerId` | Chronological statement with `opening_balance`, `running_balance`, `closing_balance` |
| `GET` | `/api/customer-transactions/customer/:customerId/statement` | Alias for statement |
| `GET` | `/api/customer-transactions/customer/:customerId/balance` | Single customer balance summary (`available_credit`, totals) |
| `GET` | `/api/customer-transactions/:id` | Get transaction by ID |
| `POST` | `/api/customer-transactions` | Post manual debit/credit (`opening_balance`, `sale`, `sale_payment`, `receipt`, `sales_return`, `credit_note`, `debit_note`, `adjustment`) |
| `POST` | `/api/customer-transactions/:id/reverse` | Post offsetting reversal entry |

---

# SECTION 7: Customer Receipts (`/api/customer-receipts`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/customer-receipts` | List receipts with `allocated_amount` and `unallocated_amount` |
| `GET` | `/api/customer-receipts/stats` | Receipt totals and counts by status |
| `GET` | `/api/customer-receipts/customer/:customerId` | Receipts collected from a customer |
| `GET` | `/api/customer-receipts/:id/allocations` | Invoice allocations for a receipt |
| `GET` | `/api/customer-receipts/:id` | Get receipt details + allocations |
| `POST` | `/api/customer-receipts` | Collect receipt (`posted` auto-posts credit ledger entry + optional inline `allocations`) |
| `POST` | `/api/customer-receipts/:id/post` | Post a `draft` receipt into customer ledger |
| `POST` | `/api/customer-receipts/:id/cancel` | Cancel receipt & create offsetting ledger debit adjustment |
| `DELETE` | `/api/customer-receipts/:id` | Delete `draft` receipt only |

---

# SECTION 8: Customer Receipt Allocations (`/api/customer-receipt-allocations`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/customer-receipt-allocations` | List invoice payment allocations |
| `GET` | `/api/customer-receipt-allocations/receipt/:receiptId` | Allocations for a receipt |
| `GET` | `/api/customer-receipt-allocations/sales/:salesId` | Allocations linked to a sales invoice |
| `GET` | `/api/customer-receipt-allocations/:id` | Get allocation by ID |
| `POST` | `/api/customer-receipt-allocations` | Row-locked single invoice allocation |
| `POST` | `/api/customer-receipt-allocations/bulk` | Distribute one receipt across multiple invoices atomically |
| `DELETE` | `/api/customer-receipt-allocations/:id` | Remove allocation |
