# Permissions Postman Pack

Contains the Postman v2.1 collection and API guide for all 40 Permissions endpoints across Modules, Module Actions, Role Permissions, and User Permission Overrides:

- [permissions.postman_collection.json](file:///c:/Users/zenfu/Desktop/pb/pooja-fashion-backend-javascript/src/modules/permissions/postman/permissions.postman_collection.json)
- [permissions-api-docs.md](file:///c:/Users/zenfu/Desktop/pb/pooja-fashion-backend-javascript/src/modules/permissions/postman/permissions-api-docs.md)

## Quick Start
1. Run `npm run migrate` and `npm run seed` (or call `POST /api/modules/seed-defaults`).
2. Import `permissions.postman_collection.json` into Postman.
3. Run **0. Authentication & Token Setup -> Login** to populate `{{auth_token}}`.
