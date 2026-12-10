# Supplier Management API Documentation

Complete HTTP reference for all **7 tables** (`044_supplier_groups.sql` – `050_supplier_transactions.sql`) in the **Supplier Management** module.

Interactive Swagger URL: **http://localhost:5000/api/docs**  
Base URLs:
- `/api/supplier-*`
- `/api/v1/supplier-*`
- `/api/supplier-management/supplier-*`

*Authentication: Every Supplier Management endpoint requires `Authorization: Bearer <token>`.*

---

## Key Business & Accounting Rules
- **Accounts Payable Sign Convention (`Credit - Debit`)**:
  - **Credit (`credit_amount > 0`)**: Increases what the shop owes the supplier (`opening_balance` payable, `purchase`, `credit_note`).
  - **Debit (`debit_amount > 0`)**: Decreases payable / increases advance (`opening_balance` advance, `payment`, `purchase_return`, `debit_note`).
  - **Outstanding Payable = `SUM(credit_amount - debit_amount)`**. A negative value indicates an advance credit held with the supplier.
- **No mutable balance column**: `total_debit`, `total_credit`, and `outstanding_payable` are always computed live from `supplier_transactions`.
- **Ledger XOR invariant**: Every `supplier_transactions` row must have either `debit_amount > 0 AND credit_amount = 0` or `credit_amount > 0 AND debit_amount = 0`.
- **Branch-scoped ledger sequence**: `supplier_transactions.branch_id` is required (`NOT NULL`) and `(company_id, branch_id, transaction_no)` is unique. When `branch_id` is omitted, the backend resolves the user's or company's default active branch automatically.
- **Immutable posted entries**: Posted `supplier_transactions` cannot be edited or deleted directly. Use `POST /api/supplier-transactions/:id/reverse` to post an offsetting adjustment entry.
- **Atomic single-default constraints**: Only one active `is_default_billing`, `is_default_shipping`, `is_primary` contact, or `is_primary` bank account may exist per supplier at a time.

---

# SECTION 1: Supplier Groups (`/api/supplier-groups`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/supplier-groups` | List supplier groups with search & pagination |
| `GET` | `/api/supplier-groups/all` | Unpaginated dropdown list |
| `GET` | `/api/supplier-groups/stats` | Group counts and max credit limit |
| `GET` | `/api/supplier-groups/check-code?group_code=TEXTILE` | Check code availability |
| `GET` | `/api/supplier-groups/company/:companyId` | List groups for a company |
| `GET` | `/api/supplier-groups/:id` | Get group by ID |
| `POST` | `/api/supplier-groups/seed-defaults` | Seed `TEXTILE`, `GARMENT`, `FABRIC`, `ACCESSORY` |
| `POST` | `/api/supplier-groups` | Create custom group (auto-derives code if omitted) |
| `PUT` | `/api/supplier-groups/:id` | Update group details |
| `PATCH` | `/api/supplier-groups/:id/status` | Activate / deactivate group |
| `DELETE` | `/api/supplier-groups/:id` | Delete group (blocked if suppliers belong to it) |

---

# SECTION 2: Suppliers Master (`/api/suppliers`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/suppliers` | Paginated search with live `total_debit`, `total_credit`, `outstanding_payable` |
| `GET` | `/api/suppliers/all` | Unpaginated active/filtered selector list |
| `GET` | `/api/suppliers/stats` | Supplier breakdown + total outstanding payables |
| `GET` | `/api/suppliers/outstanding` | Real-time supplier outstanding payable report |
| `GET` | `/api/suppliers/payables` | Alias for real-time supplier payable report |
| `GET` | `/api/suppliers/check-code?supplier_code=SUP-0001` | Check code availability |
| `GET` | `/api/suppliers/company/:companyId` | Suppliers by company ID |
| `GET` | `/api/suppliers/code/:supplierCode` | Lookup by supplier code |
| `GET` | `/api/suppliers/:id/summary` | Full profile with addresses, contacts, bank accounts, documents & payable balance |
| `GET` | `/api/suppliers/:id` | Get single supplier |
| `POST` | `/api/suppliers` | Create supplier (inherits group credit terms, supports inline `addresses`, `contacts`, `bank_accounts`, and posts `opening_balance`) |
| `PUT` | `/api/suppliers/:id` | Update supplier details |
| `PATCH` | `/api/suppliers/:id/status` | Set status (`active`, `inactive`, `blocked`) |
| `DELETE` | `/api/suppliers/:id` | Delete supplier (blocked if ledger history exists) |

---

# SECTION 3: Supplier Addresses (`/api/supplier-addresses`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/supplier-addresses` | Paginated address search (`address_type`: `office`, `billing`, `warehouse`, `both`) |
| `GET` | `/api/supplier-addresses/supplier/:supplierId` | All addresses for a supplier |
| `GET` | `/api/supplier-addresses/:id` | Get address by ID |
| `POST` | `/api/supplier-addresses` | Add office / billing / warehouse address |
| `PUT` | `/api/supplier-addresses/:id` | Update address |
| `PATCH` | `/api/supplier-addresses/:id/default-billing` | Set default billing address |
| `PATCH` | `/api/supplier-addresses/:id/default-shipping` | Set default shipping/warehouse address |
| `PATCH` | `/api/supplier-addresses/:id/status` | Activate / deactivate address |
| `DELETE` | `/api/supplier-addresses/:id` | Delete address |

---

# SECTION 4: Supplier Contacts (`/api/supplier-contacts`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/supplier-contacts` | Paginated contact search |
| `GET` | `/api/supplier-contacts/supplier/:supplierId` | All contacts for a supplier |
| `GET` | `/api/supplier-contacts/:id` | Get contact by ID |
| `POST` | `/api/supplier-contacts` | Create contact person |
| `PUT` | `/api/supplier-contacts/:id` | Update contact person |
| `PATCH` | `/api/supplier-contacts/:id/set-primary` | Atomically mark primary contact |
| `PATCH` | `/api/supplier-contacts/:id/status` | Activate / deactivate contact |
| `DELETE` | `/api/supplier-contacts/:id` | Delete contact person |

---

# SECTION 5: Supplier Bank Accounts (`/api/supplier-bank-accounts`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/supplier-bank-accounts` | Paginated bank accounts (`current`, `savings`, `other`) |
| `GET` | `/api/supplier-bank-accounts/supplier/:supplierId` | All bank accounts for a supplier |
| `GET` | `/api/supplier-bank-accounts/:id` | Get bank account by ID |
| `POST` | `/api/supplier-bank-accounts` | Create bank account (validates IFSC `^[A-Z]{4}0[A-Z0-9]{6}$`) |
| `PUT` | `/api/supplier-bank-accounts/:id` | Update bank details |
| `PATCH` | `/api/supplier-bank-accounts/:id/set-primary` | Atomically mark primary settlement bank account |
| `PATCH` | `/api/supplier-bank-accounts/:id/status` | Activate / deactivate bank account |
| `DELETE` | `/api/supplier-bank-accounts/:id` | Delete bank account |

---

# SECTION 6: Supplier Documents (`/api/supplier-documents`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/supplier-documents` | List documents with `document_type`, `expiring_within_days`, pagination |
| `GET` | `/api/supplier-documents/supplier/:supplierId` | All documents uploaded for a supplier |
| `GET` | `/api/supplier-documents/:id` | Get document metadata by ID |
| `POST` | `/api/supplier-documents` | Upload file (`multipart/form-data`) or JSON storage metadata (`gst`, `pan`, `agreement`, `license`, `other`, optional `expiry_date`) |
| `PUT` | `/api/supplier-documents/:id` | Update document metadata |
| `DELETE` | `/api/supplier-documents/:id` | Delete document metadata & clean up stored file |

---

# SECTION 7: Supplier Ledger & Payables (`/api/supplier-transactions`)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/supplier-transactions` | Filterable paginated supplier ledger (`branch_id`, `supplier_id`, `transaction_type`, date range) |
| `GET` | `/api/supplier-transactions/outstanding` | Outstanding supplier payable report (`Credit - Debit`, optional `only_payable=true`) |
| `GET` | `/api/supplier-transactions/payables` | Alias for outstanding payable report |
| `GET` | `/api/supplier-transactions/statement/:supplierId` | Chronological statement with brought-forward `opening_balance` and running payable balance |
| `GET` | `/api/supplier-transactions/supplier/:supplierId/statement` | Alternate statement path |
| `GET` | `/api/supplier-transactions/supplier/:supplierId/balance` | Real-time debit, credit, `outstanding_payable`, and `available_credit` |
| `GET` | `/api/supplier-transactions/:id` | Get ledger entry by ID |
| `POST` | `/api/supplier-transactions` | Post immutable ledger entry (`opening_balance`, `purchase`, `payment`, `purchase_return`, `adjustment`, `debit_note`, `credit_note`) |
| `POST` | `/api/supplier-transactions/payment` | Record supplier payment (`debit_amount = amount`, `credit_amount = 0`) & return updated payable balance |
| `POST` | `/api/supplier-transactions/:id/reverse` | Create offsetting reversal adjustment entry |

