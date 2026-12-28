# Permissions & Access Control API Documentation

Complete RBAC + User Override permission system for Pooja Fashion Retail ERP & POS:
1. **Modules Master** (`/api/modules`)
2. **Module Actions** (`/api/module-actions`, `/api/modules-actions`)
3. **Role Permissions** (`/api/role-permissions`)
4. **User Permissions & Effective Access** (`/api/user-permissions`, `/api/permissions/me`)

All modules are also mounted under `/api/permissions/*` and `/api/v1/*`.

---

## Resolution Priority
Effective access is resolved in exact order:
1. **Admin / SuperAdmin System Roles**: Bypass permission restrictions (`is_admin_bypass: true`).
2. **User Override (`user_permissions`)**: Explicit `true` grant or `false` denial scoped to `(company_id, user_id, action_id)`.
3. **Role Default (`role_permissions`)**: Default permission configured on the user's `role_id`.
4. **Default Deny (`false`)**: Any unconfigured module action defaults to denied.

Returning `is_allowed: null` (or using `DELETE /user/:userId/action/:actionId`) clears a user override so the user falls back to their role's permission.

---

## Middleware Usage (`src/middlewares/permission.middleware.js`)
```js
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { checkPermission, checkAnyPermission } from '../../middlewares/permission.middleware.js';

router.post('/products', verifyToken, checkPermission('PRODUCTS', 'CREATE'), createProduct);
router.get('/dashboard', verifyToken, checkAnyPermission([['DASHBOARD', 'VIEW'], ['POS_TERMINAL', 'VIEW']]), getDashboard);
```

---

## Frontend Usage
- **On Login / App Boot**: Call `GET /api/user-permissions/me` (or `GET /api/permissions/me`) for `permissions_map` and `allowed_codes`, plus `GET /api/user-permissions/me/tree` for hierarchical sidebar rendering (`has_any_allowed`).
- **Role Matrix Screen**: Call `GET /api/role-permissions/role/:roleId/tree` and save changes with `POST /api/role-permissions/bulk`.
- **User Override Screen**: Call `GET /api/user-permissions/user/:userId/tree` (displays `role_allowed`, `user_override`, `is_allowed`, and `source`) and save via `POST /api/user-permissions/bulk`.
