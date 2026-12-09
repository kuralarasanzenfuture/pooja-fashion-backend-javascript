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
} from './customerGroup.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { companyIdParamSchema } from '../shared/customerManagement.validation.js';
import {
  customerGroupIdParamSchema,
  createCustomerGroupSchema,
  updateCustomerGroupSchema,
  updateCustomerGroupStatusSchema,
  getCustomerGroupsQuerySchema,
  getAllCustomerGroupsQuerySchema,
  getCustomerGroupStatsQuerySchema,
  checkCustomerGroupCodeQuerySchema,
  seedDefaultCustomerGroupsSchema,
} from './customerGroup.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'CUSTOMER_GROUP',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'LIST CUSTOMER GROUPS',
    controller: 'customerGroupController.getAll',
    service: 'customerGroupService.getCustomerGroups',
    operation: 'List customer groups with pagination and filters',
  }),
  verifyToken,
  validate(getCustomerGroupsQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'CUSTOMER_GROUP',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET ALL CUSTOMER GROUPS',
    controller: 'customerGroupController.getAllUnpaginated',
    service: 'customerGroupService.getAllCustomerGroups',
    operation: 'Fetch all customer groups without pagination',
  }),
  verifyToken,
  validate(getAllCustomerGroupsQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/stats',
  setApiContext({
    module: 'CUSTOMER_GROUP',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET CUSTOMER GROUP STATS',
    controller: 'customerGroupController.getStats',
    service: 'customerGroupService.getCustomerGroupStats',
    operation: 'Fetch customer group aggregate statistics',
  }),
  verifyToken,
  validate(getCustomerGroupStatsQuerySchema, 'query'),
  getStats
);

router.get(
  '/check-code',
  setApiContext({
    module: 'CUSTOMER_GROUP',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'CHECK CUSTOMER GROUP CODE',
    controller: 'customerGroupController.checkCode',
    service: 'customerGroupService.checkCustomerGroupCode',
    operation: 'Check availability of customer group code',
  }),
  verifyToken,
  validate(checkCustomerGroupCodeQuerySchema, 'query'),
  checkCode
);

router.get(
  '/company/:companyId',
  setApiContext({
    module: 'CUSTOMER_GROUP',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET CUSTOMER GROUPS BY COMPANY',
    controller: 'customerGroupController.getByCompanyId',
    service: 'customerGroupService.getCustomerGroupsByCompanyId',
    operation: 'Fetch all customer groups belonging to a company',
  }),
  verifyToken,
  validate(companyIdParamSchema, 'params'),
  getByCompanyId
);

router.post(
  '/seed-defaults',
  setApiContext({
    module: 'CUSTOMER_GROUP',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'SEED DEFAULT CUSTOMER GROUPS',
    controller: 'customerGroupController.seedDefaults',
    service: 'customerGroupService.seedDefaultCustomerGroups',
    operation: 'Seed RETAIL, WHOLESALE, and VIP customer groups',
  }),
  verifyToken,
  validate(seedDefaultCustomerGroupsSchema, 'body'),
  seedDefaults
);

router.get(
  '/:id',
  setApiContext({
    module: 'CUSTOMER_GROUP',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET CUSTOMER GROUP BY ID',
    controller: 'customerGroupController.getById',
    service: 'customerGroupService.getCustomerGroupById',
    operation: 'Fetch customer group details by ID',
  }),
  verifyToken,
  validate(customerGroupIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'CUSTOMER_GROUP',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'CREATE CUSTOMER GROUP',
    controller: 'customerGroupController.create',
    service: 'customerGroupService.createCustomerGroup',
    operation: 'Create new customer group',
  }),
  verifyToken,
  validate(createCustomerGroupSchema, 'body'),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'CUSTOMER_GROUP',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'UPDATE CUSTOMER GROUP',
    controller: 'customerGroupController.update',
    service: 'customerGroupService.updateCustomerGroup',
    operation: 'Update existing customer group',
  }),
  verifyToken,
  validate(customerGroupIdParamSchema, 'params'),
  validate(updateCustomerGroupSchema, 'body'),
  update
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'CUSTOMER_GROUP',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'UPDATE CUSTOMER GROUP STATUS',
    controller: 'customerGroupController.updateStatus',
    service: 'customerGroupService.updateCustomerGroupStatus',
    operation: 'Activate or deactivate customer group',
  }),
  verifyToken,
  validate(customerGroupIdParamSchema, 'params'),
  validate(updateCustomerGroupStatusSchema, 'body'),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'CUSTOMER_GROUP',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'DELETE CUSTOMER GROUP',
    controller: 'customerGroupController.remove',
    service: 'customerGroupService.deleteCustomerGroup',
    operation: 'Delete customer group',
  }),
  verifyToken,
  validate(customerGroupIdParamSchema, 'params'),
  remove
);

export default router;

