import { Router } from 'express';
import {
  getAll,
  getAllUnpaginated,
  getByCompanyId,
  getStats,
  checkCode,
  getById,
  create,
  seedDefaults,
  update,
  updateStatus,
  remove,
} from './supplierGroup.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { companyIdParamSchema } from '../shared/supplierManagement.validation.js';
import {
  supplierGroupIdParamSchema,
  createSupplierGroupSchema,
  updateSupplierGroupSchema,
  updateSupplierGroupStatusSchema,
  getSupplierGroupsQuerySchema,
  getAllSupplierGroupsQuerySchema,
  getSupplierGroupStatsQuerySchema,
  checkSupplierGroupCodeQuerySchema,
  seedDefaultSupplierGroupsSchema,
} from './supplierGroup.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'SUPPLIER_GROUP',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'LIST SUPPLIER GROUPS',
    controller: 'supplierGroupController.getAll',
    service: 'supplierGroupService.getSupplierGroups',
    operation: 'List supplier groups with pagination and filters',
  }),
  verifyToken,
  validate(getSupplierGroupsQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'SUPPLIER_GROUP',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'GET ALL SUPPLIER GROUPS',
    controller: 'supplierGroupController.getAllUnpaginated',
    service: 'supplierGroupService.getAllSupplierGroups',
    operation: 'Fetch all supplier groups without pagination',
  }),
  verifyToken,
  validate(getAllSupplierGroupsQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/stats',
  setApiContext({
    module: 'SUPPLIER_GROUP',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'GET SUPPLIER GROUP STATS',
    controller: 'supplierGroupController.getStats',
    service: 'supplierGroupService.getSupplierGroupStats',
    operation: 'Fetch supplier group aggregate statistics',
  }),
  verifyToken,
  validate(getSupplierGroupStatsQuerySchema, 'query'),
  getStats
);

router.get(
  '/check-code',
  setApiContext({
    module: 'SUPPLIER_GROUP',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'CHECK SUPPLIER GROUP CODE',
    controller: 'supplierGroupController.checkCode',
    service: 'supplierGroupService.checkSupplierGroupCode',
    operation: 'Check availability of supplier group code',
  }),
  verifyToken,
  validate(checkSupplierGroupCodeQuerySchema, 'query'),
  checkCode
);

router.get(
  '/company/:companyId',
  setApiContext({
    module: 'SUPPLIER_GROUP',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'GET SUPPLIER GROUPS BY COMPANY',
    controller: 'supplierGroupController.getByCompanyId',
    service: 'supplierGroupService.getSupplierGroupsByCompanyId',
    operation: 'Fetch all supplier groups belonging to a company',
  }),
  verifyToken,
  validate(companyIdParamSchema, 'params'),
  getByCompanyId
);

router.post(
  '/seed-defaults',
  setApiContext({
    module: 'SUPPLIER_GROUP',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'SEED DEFAULT SUPPLIER GROUPS',
    controller: 'supplierGroupController.seedDefaults',
    service: 'supplierGroupService.seedDefaultSupplierGroups',
    operation: 'Seed TEXTILE, GARMENT, FABRIC, and ACCESSORY supplier groups',
  }),
  verifyToken,
  validate(seedDefaultSupplierGroupsSchema, 'body'),
  seedDefaults
);

router.get(
  '/:id',
  setApiContext({
    module: 'SUPPLIER_GROUP',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'GET SUPPLIER GROUP BY ID',
    controller: 'supplierGroupController.getById',
    service: 'supplierGroupService.getSupplierGroupById',
    operation: 'Fetch supplier group details by ID',
  }),
  verifyToken,
  validate(supplierGroupIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'SUPPLIER_GROUP',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'CREATE SUPPLIER GROUP',
    controller: 'supplierGroupController.create',
    service: 'supplierGroupService.createSupplierGroup',
    operation: 'Create new supplier group',
  }),
  verifyToken,
  validate(createSupplierGroupSchema, 'body'),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'SUPPLIER_GROUP',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'UPDATE SUPPLIER GROUP',
    controller: 'supplierGroupController.update',
    service: 'supplierGroupService.updateSupplierGroup',
    operation: 'Update existing supplier group',
  }),
  verifyToken,
  validate(supplierGroupIdParamSchema, 'params'),
  validate(updateSupplierGroupSchema, 'body'),
  update
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'SUPPLIER_GROUP',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'UPDATE SUPPLIER GROUP STATUS',
    controller: 'supplierGroupController.updateStatus',
    service: 'supplierGroupService.updateSupplierGroupStatus',
    operation: 'Activate or deactivate supplier group',
  }),
  verifyToken,
  validate(supplierGroupIdParamSchema, 'params'),
  validate(updateSupplierGroupStatusSchema, 'body'),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'SUPPLIER_GROUP',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'DELETE SUPPLIER GROUP',
    controller: 'supplierGroupController.remove',
    service: 'supplierGroupService.deleteSupplierGroup',
    operation: 'Delete supplier group',
  }),
  verifyToken,
  validate(supplierGroupIdParamSchema, 'params'),
  remove
);

export default router;

