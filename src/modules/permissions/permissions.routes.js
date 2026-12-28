import { Router } from 'express';
import moduleRoutes from './modules/module.routes.js';
import moduleActionRoutes from './moduleActions/moduleAction.routes.js';
import rolePermissionRoutes from './rolePermissions/rolePermission.routes.js';
import userPermissionRoutes from './userPermissions/userPermission.routes.js';
import { getMyPermissions, getMyPermissionsTree } from './userPermissions/userPermission.controller.js';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validation.middleware.js';
import { userPermissionsQuerySchema } from './userPermissions/userPermission.validation.js';
import { setApiContext } from '../../middlewares/apiLogger.middleware.js';

const router = Router();

// Current logged-in user shortcuts for frontend app initialization
router.get(
  '/me',
  setApiContext({
    module: 'USER_PERMISSIONS',
    category: 'ACCESS CONTROL',
    subcategory: 'GET MY PERMISSIONS',
    controller: 'userPermissionController.getMyPermissions',
    service: 'userPermissionService.getMyPermissions',
    operation: 'Fetch current logged-in user permissions summary and lookup map',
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
    operation: 'Fetch current logged-in user navigation & permission tree',
  }),
  verifyToken,
  validate(userPermissionsQuerySchema, 'query'),
  getMyPermissionsTree
);

router.use('/modules', moduleRoutes);
router.use('/module-actions', moduleActionRoutes);
router.use('/modules-actions', moduleActionRoutes);
router.use('/module_actions', moduleActionRoutes);
router.use('/role-permissions', rolePermissionRoutes);
router.use('/role_permissions', rolePermissionRoutes);
router.use('/user-permissions', userPermissionRoutes);
router.use('/user_permissions', userPermissionRoutes);

export {
  moduleRoutes,
  moduleActionRoutes,
  rolePermissionRoutes,
  userPermissionRoutes,
};

export default router;
