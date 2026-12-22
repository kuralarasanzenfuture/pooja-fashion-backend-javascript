# Employee Management API Documentation

Complete reference for Pooja Fashion ERP Employee Management:
1. **Departments** (`/api/departments`)
2. **Employee Designations** (`/api/employee-designations`)
3. **Employees Master** (`/api/employees`)
4. **Employee Branch Assignments** (`/api/employee-branch-assignments`)
5. **Employee Emergency Contacts** (`/api/employee-emergency-contacts`)
6. **Employee Bank Accounts** (`/api/employee-bank-accounts`)
7. **Employee Documents** (`/api/employee-documents`)
8. **Employee Shifts** (`/api/employee-shifts`)
9. **Employee Salary History** (`/api/employee-salary-history`)
10. **Employee Shift Assignments** (`/api/employee-shift-assignments`)
11. **Employee Daily Attendance** (`/api/employee-attendance`)
12. **Employee Attendance Logs** (`/api/employee-attendance-logs`)

All modules are also mounted under `/api/v1/*` and `/api/employee-management/*`.

---

## Security & Privacy Rules
- **Tenant Isolation**: Every query and foreign key (`department_id`, `designation_id`, `branch_id`, `shift_id`, `reporting_manager_id`, `user_id`) is verified against the resolved `company_id`.
- **Encryption at Rest**: `employee_bank_accounts.account_number_encrypted` and `employee_documents.document_number_encrypted` are encrypted with AES-256-GCM before storage. Responses return masked values (`account_number_masked`, `account_number_last4`, `document_number_masked`) unless `?reveal=true` is requested.
- **Salary Revision Auto-Calculation**: `gross_salary = basic_salary + allowances` and `net_salary = gross_salary - deductions` when not explicitly overridden, automatically closing open prior salary records (`close_previous: true`).

---

## Default Shift Masters (`POST /api/employee-shifts/seed-defaults`)
| Shift Code | Shift Name | Start | End | Break | Grace |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `MORNING` | Morning Shift | `09:00` | `17:00` | `30 min` | `10 min` |
| `EVENING` | Evening Shift | `13:00` | `21:00` | `30 min` | `10 min` |
| `GENERAL` | General Shift | `09:30` | `18:30` | `60 min` | `10 min` |

---

## Suggested Document Types (`GET /api/employee-documents/types`)
| Code | Document |
| :--- | :--- |
| `aadhaar` | Aadhaar Card |
| `pan` | PAN Card |
| `photo` | Passport Size Photo |
| `signature` | Employee Signature |
| `education_certificate` | Education Certificate |
| `experience_certificate` | Experience Certificate |
| `address_proof` | Address Proof |
| `offer_letter` | Offer Letter |
| `appointment_letter` | Appointment Letter |
| `other` | Other Document |

---

## Attendance Rules & Shift Calculations
- **Shift-Linked Metrics**: Attendance checks automatically compute `total_work_minutes` (with optional fixed `break_minutes` deduction via `deduct_break`), `late_minutes` beyond `shift.grace_minutes`, `early_departure_minutes`, and `overtime_minutes` in `Asia/Kolkata` timezone.
- **Manual Leave / Holiday / Week-Off Entry**: `POST /api/employee-attendance/manual-entry` allows marking single employees, employee lists, or all active branch employees for single dates or date ranges (up to 31 days).
- **Biometric / RFID Punch Rollup**: Recording `check_in` / `check_out` events via `POST /api/employee-attendance-logs` (`/punch` or `/sync` with idempotent `external_event_id`) automatically synchronizes daily attendance. Source values accept case-insensitive input (e.g., `RFID` -> `rfid`).
