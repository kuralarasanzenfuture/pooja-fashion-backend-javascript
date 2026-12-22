# Employee Management Postman Pack

This folder contains API documentation and a Postman v2.1 collection covering all 12 Employee Management modules (115 endpoints total):

- [employee-management.postman_collection.json](file:///c:/Users/zenfu/Desktop/pb/pooja-fashion-backend-javascript/src/modules/employeeManagement/postman/employee-management.postman_collection.json) — Complete Postman collection across Departments, Designations, Employees, Branch Assignments, Emergency Contacts, Bank Accounts, Documents, Shifts, Salary History, Shift Assignments, Attendance, and Attendance Logs.
- [employee-management-api-docs.md](file:///c:/Users/zenfu/Desktop/pb/pooja-fashion-backend-javascript/src/modules/employeeManagement/postman/employee-management-api-docs.md) — Endpoint reference, payloads, validation rules, shift templates, salary breakdown rules, encryption details, and suggested document types.

## Quick Start
1. Import `employee-management.postman_collection.json` into Postman.
2. Run **0. Authentication & Token Setup -> Login** to populate `{{auth_token}}`.
3. Optionally seed defaults via `POST /api/departments/seed-defaults`, `POST /api/employee-designations/seed-defaults`, `POST /api/employee-shifts/seed-defaults`, or run `npm run seed`.
4. All endpoints enforce JWT auth (`verifyToken`) and multi-tenant company isolation.
