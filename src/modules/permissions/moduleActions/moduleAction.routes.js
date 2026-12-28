import { Router } from 'express';
import {
  getAll,
  getAllUnpaginated,
  getTree,
  getFlat,
  getStats,
  getByModule,
  getById,
  create,
  createBulk,
  update,
  updateStatus,
  remove,
} from './moduleAction.controller.js';
import { verifyToken, adminOnly } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { moduleIdParamSchema } from '../shared/permission.validation.js';
import {
  actionIdParamSchema,
  createModuleActionSchema,
  bulkCreateModuleActionsSchema,
  updateModuleActionSchema,
  updateModuleActionStatusSchema,
  getModuleActionsQuerySchema,
} from './moduleAction.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'LIST MODULE ACTIONS',
    controller: 'moduleActionController.getAll',
    service: 'moduleActionService.getModuleActions',
    operation: 'List module actions with pagination',
  }),
  verifyToken,
  validate(getModuleActionsQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'GET ALL MODULE ACTIONS',
    controller: 'moduleActionController.getAllUnpaginated',
    service: 'moduleActionService.getAllModuleActions',
    operation: 'Fetch all module actions without pagination',
  }),
  verifyToken,
  validate(getModuleActionsQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/tree',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'GET MODULE ACTIONS TREE',
    controller: 'moduleActionController.getTree',
    service: 'moduleActionService.getModuleActionsTree',
    operation: 'Fetch full module hierarchy with nested actions for UI permissions matrix',
  }),
  verifyToken,
  getTree
);

router.get(
  '/flat',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'GET MODULE ACTIONS FLAT',
    controller: 'moduleActionController.getFlat',
    service: 'moduleActionService.getModuleActionsFlat',
    operation: 'Fetch flat module-action matrix rows for UI tables',
  }),
  verifyToken,
  getFlat
);

router.get(
  '/stats',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'GET MODULE ACTION STATS',
    controller: 'moduleActionController.getStats',
    service: 'moduleActionService.getModuleActionStats',
    operation: 'Fetch module action statistics',
  }),
  verifyToken,
  getStats
);

router.get(
  '/module/:moduleId',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'GET ACTIONS BY MODULE',
    controller: 'moduleActionController.getByModule',
    service: 'moduleActionService.getActionsByModule',
    operation: 'Fetch all actions configured for a module',
  }),
  verifyToken,
  validate(moduleIdParamSchema, 'params'),
  getByModule
);

router.post(
  '/',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'CREATE MODULE ACTION',
    controller: 'moduleActionController.create',
    service: 'moduleActionService.createModuleAction',
    operation: 'Create a permission action under a leaf module',
  }),
  verifyToken,
  adminOnly,
  validate(createModuleActionSchema),
  create
);

router.post(
  '/bulk',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'BULK CREATE MODULE ACTIONS',
    controller: 'moduleActionController.createBulk',
    service: 'moduleActionService.bulkCreateModuleActions',
    operation: 'Batch upsert multiple actions under a leaf module',
  }),
  verifyToken,
  adminOnly,
  validate(bulkCreateModuleActionsSchema),
  createBulk
);

router.get(
  '/:id',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'GET MODULE ACTION BY ID',
    controller: 'moduleActionController.getById',
    service: 'moduleActionService.getModuleActionById',
    operation: 'Fetch module action by ID',
  }),
  verifyToken,
  validate(actionIdParamSchema, 'params'),
  getById
);

router.put(
  '/:id',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'UPDATE MODULE ACTION',
    controller: 'moduleActionController.update',
    service: 'moduleActionService.updateModuleAction',
    operation: 'Update a module action',
  }),
  verifyToken,
  adminOnly,
  validate(actionIdParamSchema, 'params'),
  validate(updateModuleActionSchema),
  update
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'TOGGLE MODULE ACTION STATUS',
    controller: 'moduleActionController.updateStatus',
    service: 'moduleActionService.updateModuleActionStatus',
    operation: 'Activate or deactivate a module action',
  }),
  verifyToken,
  adminOnly,
  validate(actionIdParamSchema, 'params'),
  validate(updateModuleActionStatusSchema),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'DELETE MODULE ACTION',
    controller: 'moduleActionController.remove',
    service: 'moduleActionService.deleteModuleAction',
    operation: 'Delete unreferenced module action',
  }),
  verifyToken,
  adminOnly,
  validate(actionIdParamSchema, 'params'),
  remove
);

export default router;
