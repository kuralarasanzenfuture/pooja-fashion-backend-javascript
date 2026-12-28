import { Router } from 'express';
import {
  getAll,
  getAllUnpaginated,
  getTree,
  getStats,
  checkCode,
  getById,
  create,
  seedDefaults,
  update,
  updateStatus,
  remove,
} from './module.controller.js';
import { verifyToken, adminOnly } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  moduleIdParamSchema,
  createModuleSchema,
  updateModuleSchema,
  updateModuleStatusSchema,
  checkModuleCodeQuerySchema,
  getModulesQuerySchema,
} from './module.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'LIST MODULES',
    controller: 'moduleController.getAll',
    service: 'moduleService.getModules',
    operation: 'List system permission modules with pagination',
  }),
  verifyToken,
  validate(getModulesQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'GET ALL MODULES',
    controller: 'moduleController.getAllUnpaginated',
    service: 'moduleService.getAllModules',
    operation: 'Fetch all system modules without pagination',
  }),
  verifyToken,
  validate(getModulesQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/tree',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'GET MODULE TREE',
    controller: 'moduleController.getTree',
    service: 'moduleService.getModuleTree',
    operation: 'Fetch hierarchical module tree (optionally with actions)',
  }),
  verifyToken,
  validate(getModulesQuerySchema, 'query'),
  getTree
);

router.get(
  '/stats',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'GET MODULE STATS',
    controller: 'moduleController.getStats',
    service: 'moduleService.getModuleStats',
    operation: 'Fetch module and action counts',
  }),
  verifyToken,
  getStats
);

router.get(
  '/check-code',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'CHECK MODULE CODE',
    controller: 'moduleController.checkCode',
    service: 'moduleService.checkModuleCode',
    operation: 'Check module code availability',
  }),
  verifyToken,
  validate(checkModuleCodeQuerySchema, 'query'),
  checkCode
);

router.post(
  '/seed-defaults',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'SEED DEFAULT MODULES',
    controller: 'moduleController.seedDefaults',
    service: 'moduleService.seedDefaultModules',
    operation: 'Seed or sync default ERP modules and standard actions',
  }),
  verifyToken,
  adminOnly,
  seedDefaults
);

router.post(
  '/',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'CREATE MODULE',
    controller: 'moduleController.create',
    service: 'moduleService.createModule',
    operation: 'Create a new system module',
  }),
  verifyToken,
  adminOnly,
  validate(createModuleSchema),
  create
);

router.get(
  '/:id',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'GET MODULE BY ID',
    controller: 'moduleController.getById',
    service: 'moduleService.getModuleById',
    operation: 'Fetch module details, actions, and direct child modules',
  }),
  verifyToken,
  validate(moduleIdParamSchema, 'params'),
  getById
);

router.put(
  '/:id',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'UPDATE MODULE',
    controller: 'moduleController.update',
    service: 'moduleService.updateModule',
    operation: 'Update system module',
  }),
  verifyToken,
  adminOnly,
  validate(moduleIdParamSchema, 'params'),
  validate(updateModuleSchema),
  update
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'TOGGLE MODULE STATUS',
    controller: 'moduleController.updateStatus',
    service: 'moduleService.updateModuleStatus',
    operation: 'Activate or deactivate a module',
  }),
  verifyToken,
  adminOnly,
  validate(moduleIdParamSchema, 'params'),
  validate(updateModuleStatusSchema),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'MODULES_MASTER',
    category: 'ACCESS CONTROL',
    subcategory: 'DELETE MODULE',
    controller: 'moduleController.remove',
    service: 'moduleService.deleteModule',
    operation: 'Delete system module if unreferenced',
  }),
  verifyToken,
  adminOnly,
  validate(moduleIdParamSchema, 'params'),
  remove
);

export default router;
