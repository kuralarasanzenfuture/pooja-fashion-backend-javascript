import { Router } from 'express';
import {
  getMyPermissions,
  getMyPermissionsTree,
  setUserPermissions,
  getUserPermissions,
  getTreeUserPermissions,
  setSingleUserPermission,
  deleteSingleUserOverride,
  clearAllUserOverrides,
  getStats,
} from './userPermission.controller.js';
import { verifyToken, adminOnly } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  userIdParamSchema,
  userActionParamSchema,
  bulkUserPermissionSchema,
  setSingleUserPermissionSchema,
  userPermissionsQuerySchema,
} from './userPermission.validation.js';

const router = Router();

router.get(
  '/me',
  setApiContext({
    module: 'USER_PERMISSIONS',
    category: 'ACCESS CONTROL',
    subcategory: 'GET MY PERMISSIONS',
    controller: 'userPermissionController.getMyPermissions',
    service: 'userPermissionService.getMyPermissions',
    operation: 'Fetch effective permission map and allowed action codes for current user',
  }),
  verifyToken,
  validate(userPermissionsQuerySchema, 'query'),
  getMyPermissions
);

router.get(
  '/me/tree',
  setApiContext({
    module: 'USER_PERMISSIONS',
    category: 'ACCESS CONTROL',
    subcategory: 'GET MY PERMISSIONS TREE',
    controller: 'userPermissionController.getMyPermissionsTree',
    service: 'userPermissionService.getMyPermissionsTree',
    operation: 'Fetch effective navigation & permission tree for current user',
  }),
  verifyToken,
  validate(userPermissionsQuerySchema, 'query'),
  getMyPermissionsTree
);

router.get(
  '/stats',
  setApiContext({
    module: 'USER_PERMISSIONS',
    category: 'ACCESS CONTROL',
    subcategory: 'GET USER PERMISSION STATS',
    controller: 'userPermissionController.getStats',
    service: 'userPermissionService.getUserPermissionStats',
    operation: 'Fetch user permission override counts for company',
  }),
  verifyToken,
  adminOnly,
  validate(userPermissionsQuerySchema, 'query'),
  getStats
);

router.post(
  '/bulk',
  setApiContext({
    module: 'USER_PERMISSIONS',
    category: 'ACCESS CONTROL',
    subcategory: 'BULK SET USER PERMISSIONS',
    controller: 'userPermissionController.setUserPermissions',
    service: 'userPermissionService.bulkUpsertUserPermissions',
    operation: 'Bulk upsert or reset user-specific permission overrides',
  }),
  verifyToken,
  adminOnly,
  validate(bulkUserPermissionSchema),
  setUserPermissions
);

router.get(
  '/user/:userId/tree',
  setApiContext({
    module: 'USER_PERMISSIONS',
    category: 'ACCESS CONTROL',
    subcategory: 'GET USER PERMISSIONS TREE',
    controller: 'userPermissionController.getTreeUserPermissions',
    service: 'userPermissionService.getUserPermissionsTree',
    operation: 'Fetch effective module tree (user override > role permission) for a user',
  }),
  verifyToken,
  validate(userIdParamSchema, 'params'),
  validate(userPermissionsQuerySchema, 'query'),
  getTreeUserPermissions
);

router.get(
  '/user/:userId',
  setApiContext({
    module: 'USER_PERMISSIONS',
    category: 'ACCESS CONTROL',
    subcategory: 'GET USER PERMISSIONS FLAT',
    controller: 'userPermissionController.getUserPermissions',
    service: 'userPermissionService.getUserPermissions',
    operation: 'Fetch flat merged permissions (user override > role permission) for a user',
  }),
  verifyToken,
  validate(userIdParamSchema, 'params'),
  validate(userPermissionsQuerySchema, 'query'),
  getUserPermissions
);

router.put(
  '/user/:userId/action/:actionId',
  setApiContext({
    module: 'USER_PERMISSIONS',
    category: 'ACCESS CONTROL',
    subcategory: 'SET SINGLE USER PERMISSION',
    controller: 'userPermissionController.setSingleUserPermission',
    service: 'userPermissionService.setSingleUserPermission',
    operation: 'Grant, deny, or clear an explicit user action override',
  }),
  verifyToken,
  adminOnly,
  validate(userActionParamSchema, 'params'),
  validate(setSingleUserPermissionSchema),
  setSingleUserPermission
);

router.delete(
  '/user/:userId/action/:actionId',
  setApiContext({
    module: 'USER_PERMISSIONS',
    category: 'ACCESS CONTROL',
    subcategory: 'DELETE SINGLE USER OVERRIDE',
    controller: 'userPermissionController.deleteSingleUserOverride',
    service: 'userPermissionService.setSingleUserPermission',
    operation: 'Remove user action override and revert to role permission',
  }),
  verifyToken,
  adminOnly,
  validate(userActionParamSchema, 'params'),
  validate(userPermissionsQuerySchema, 'query'),
  deleteSingleUserOverride
);

router.delete(
  '/user/:userId/overrides',
  setApiContext({
    module: 'USER_PERMISSIONS',
    category: 'ACCESS CONTROL',
    subcategory: 'CLEAR USER PERMISSION OVERRIDES',
    controller: 'userPermissionController.clearAllUserOverrides',
    service: 'userPermissionService.resetUserPermissionOverrides',
    operation: 'Clear all permission overrides for a user and inherit role permissions',
  }),
  verifyToken,
  adminOnly,
  validate(userIdParamSchema, 'params'),
  validate(userPermissionsQuerySchema, 'query'),
  clearAllUserOverrides
);

export default router;
