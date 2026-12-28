import { Router } from 'express';
import {
  setRolePermissions,
  getRolePermissions,
  getTreeRolePermissions,
  setSingleRolePermission,
  copyPermissions,
  applyPreset,
  deleteSingleRolePermission,
  getStats,
} from './rolePermission.controller.js';
import { verifyToken, adminOnly } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  roleIdParamSchema,
  roleActionParamSchema,
  bulkRolePermissionSchema,
  setSingleRolePermissionSchema,
  copyRolePermissionsSchema,
  applyRolePresetSchema,
  rolePermissionsQuerySchema,
} from './rolePermission.validation.js';

const router = Router();

router.get(
  '/stats',
  setApiContext({
    module: 'ROLE_PERMISSIONS',
    category: 'ACCESS CONTROL',
    subcategory: 'GET ROLE PERMISSION STATS',
    controller: 'rolePermissionController.getStats',
    service: 'rolePermissionService.getRolePermissionStats',
    operation: 'Fetch role permission assignment statistics',
  }),
  verifyToken,
  validate(rolePermissionsQuerySchema, 'query'),
  getStats
);

router.post(
  '/bulk',
  setApiContext({
    module: 'ROLE_PERMISSIONS',
    category: 'ACCESS CONTROL',
    subcategory: 'BULK SET ROLE PERMISSIONS',
    controller: 'rolePermissionController.setRolePermissions',
    service: 'rolePermissionService.bulkUpsertRolePermissions',
    operation: 'Bulk assign or update permissions for a role',
  }),
  verifyToken,
  adminOnly,
  validate(bulkRolePermissionSchema),
  setRolePermissions
);

router.post(
  '/copy',
  setApiContext({
    module: 'ROLE_PERMISSIONS',
    category: 'ACCESS CONTROL',
    subcategory: 'COPY ROLE PERMISSIONS',
    controller: 'rolePermissionController.copyPermissions',
    service: 'rolePermissionService.copyRolePermissions',
    operation: 'Copy module action permissions from one role to another',
  }),
  verifyToken,
  adminOnly,
  validate(copyRolePermissionsSchema),
  copyPermissions
);

router.post(
  '/role/:roleId/apply-preset',
  setApiContext({
    module: 'ROLE_PERMISSIONS',
    category: 'ACCESS CONTROL',
    subcategory: 'APPLY ROLE PERMISSION PRESET',
    controller: 'rolePermissionController.applyPreset',
    service: 'rolePermissionService.applyPresetToRole',
    operation: 'Apply default ERP preset permissions (CASHIER, STORE_MANAGER, etc.) to a role',
  }),
  verifyToken,
  adminOnly,
  validate(roleIdParamSchema, 'params'),
  validate(applyRolePresetSchema),
  applyPreset
);

router.get(
  '/role/:roleId/tree',
  setApiContext({
    module: 'ROLE_PERMISSIONS',
    category: 'ACCESS CONTROL',
    subcategory: 'GET ROLE PERMISSIONS TREE',
    controller: 'rolePermissionController.getTreeRolePermissions',
    service: 'rolePermissionService.getRolePermissionsTree',
    operation: 'Fetch hierarchical module permission matrix for a role',
  }),
  verifyToken,
  validate(roleIdParamSchema, 'params'),
  validate(rolePermissionsQuerySchema, 'query'),
  getTreeRolePermissions
);

router.get(
  '/role/:roleId',
  setApiContext({
    module: 'ROLE_PERMISSIONS',
    category: 'ACCESS CONTROL',
    subcategory: 'GET ROLE PERMISSIONS FLAT',
    controller: 'rolePermissionController.getRolePermissions',
    service: 'rolePermissionService.getRolePermissions',
    operation: 'Fetch flat module-action permissions for a role',
  }),
  verifyToken,
  validate(roleIdParamSchema, 'params'),
  validate(rolePermissionsQuerySchema, 'query'),
  getRolePermissions
);

router.put(
  '/role/:roleId/action/:actionId',
  setApiContext({
    module: 'ROLE_PERMISSIONS',
    category: 'ACCESS CONTROL',
    subcategory: 'SET SINGLE ROLE PERMISSION',
    controller: 'rolePermissionController.setSingleRolePermission',
    service: 'rolePermissionService.setSingleRolePermission',
    operation: 'Toggle a single module action permission for a role',
  }),
  verifyToken,
  adminOnly,
  validate(roleActionParamSchema, 'params'),
  validate(setSingleRolePermissionSchema),
  setSingleRolePermission
);

router.delete(
  '/role/:roleId/action/:actionId',
  setApiContext({
    module: 'ROLE_PERMISSIONS',
    category: 'ACCESS CONTROL',
    subcategory: 'DELETE SINGLE ROLE PERMISSION',
    controller: 'rolePermissionController.deleteSingleRolePermission',
    service: 'rolePermissionService.deleteSingleRolePermission',
    operation: 'Delete a single role permission entry',
  }),
  verifyToken,
  adminOnly,
  validate(roleActionParamSchema, 'params'),
  deleteSingleRolePermission
);

export default router;
