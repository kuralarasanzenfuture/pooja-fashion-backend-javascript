import { Router } from 'express';
import {
  getAll,
  getAllUnpaginated,
  getByBranchId,
  getStats,
  getById,
  create,
  seedDefaults,
  update,
  setDefault,
  updateStatus,
  remove,
} from './stockLocation.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { branchIdParamSchema } from '../shared/stockManagement.validation.js';
import {
  stockLocationIdParamSchema,
  createStockLocationSchema,
  updateStockLocationSchema,
  updateStockLocationStatusSchema,
  seedDefaultStockLocationsSchema,
  getStockLocationsQuerySchema,
  getAllStockLocationsQuerySchema,
  getStockLocationStatsQuerySchema,
} from './stockLocation.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'STOCK_LOCATION',
    category: 'STOCK MANAGEMENT',
    subcategory: 'LIST STOCK LOCATIONS',
    controller: 'stockLocationController.getAll',
    service: 'stockLocationService.getStockLocations',
    operation: 'List stock locations (shop, warehouse, damaged, quarantine, transit)',
  }),
  verifyToken,
  validate(getStockLocationsQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'STOCK_LOCATION',
    category: 'STOCK MANAGEMENT',
    subcategory: 'GET ALL STOCK LOCATIONS',
    controller: 'stockLocationController.getAllUnpaginated',
    service: 'stockLocationService.getAllStockLocations',
    operation: 'Fetch all stock locations without pagination',
  }),
  verifyToken,
  validate(getAllStockLocationsQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/stats',
  setApiContext({
    module: 'STOCK_LOCATION',
    category: 'STOCK MANAGEMENT',
    subcategory: 'GET STOCK LOCATION STATS',
    controller: 'stockLocationController.getStats',
    service: 'stockLocationService.getStockLocationStats',
    operation: 'Fetch stock location aggregate counts',
  }),
  verifyToken,
  validate(getStockLocationStatsQuerySchema, 'query'),
  getStats
);

router.get(
  '/branch/:branchId',
  setApiContext({
    module: 'STOCK_LOCATION',
    category: 'STOCK MANAGEMENT',
    subcategory: 'GET STOCK LOCATIONS BY BRANCH',
    controller: 'stockLocationController.getByBranchId',
    service: 'stockLocationService.getStockLocationsByBranch',
    operation: 'Fetch all stock locations belonging to a branch',
  }),
  verifyToken,
  validate(branchIdParamSchema, 'params'),
  getByBranchId
);

router.post(
  '/seed-defaults',
  setApiContext({
    module: 'STOCK_LOCATION',
    category: 'STOCK MANAGEMENT',
    subcategory: 'SEED DEFAULT STOCK LOCATIONS',
    controller: 'stockLocationController.seedDefaults',
    service: 'stockLocationService.seedDefaultStockLocations',
    operation: 'Seed MAIN-SHOP, MAIN-WH, and DAMAGED-BIN stock locations',
  }),
  verifyToken,
  validate(seedDefaultStockLocationsSchema, 'body'),
  seedDefaults
);

router.get(
  '/:id',
  setApiContext({
    module: 'STOCK_LOCATION',
    category: 'STOCK MANAGEMENT',
    subcategory: 'GET STOCK LOCATION BY ID',
    controller: 'stockLocationController.getById',
    service: 'stockLocationService.getStockLocationById',
    operation: 'Fetch single stock location by ID',
  }),
  verifyToken,
  validate(stockLocationIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'STOCK_LOCATION',
    category: 'STOCK MANAGEMENT',
    subcategory: 'CREATE STOCK LOCATION',
    controller: 'stockLocationController.create',
    service: 'stockLocationService.createStockLocation',
    operation: 'Create new stock location with atomic default toggle',
  }),
  verifyToken,
  validate(createStockLocationSchema, 'body'),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'STOCK_LOCATION',
    category: 'STOCK MANAGEMENT',
    subcategory: 'UPDATE STOCK LOCATION',
    controller: 'stockLocationController.update',
    service: 'stockLocationService.updateStockLocation',
    operation: 'Update existing stock location',
  }),
  verifyToken,
  validate(stockLocationIdParamSchema, 'params'),
  validate(updateStockLocationSchema, 'body'),
  update
);

router.patch(
  '/:id/set-default',
  setApiContext({
    module: 'STOCK_LOCATION',
    category: 'STOCK MANAGEMENT',
    subcategory: 'SET DEFAULT STOCK LOCATION',
    controller: 'stockLocationController.setDefault',
    service: 'stockLocationService.setDefaultStockLocation',
    operation: 'Mark stock location as branch default',
  }),
  verifyToken,
  validate(stockLocationIdParamSchema, 'params'),
  setDefault
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'STOCK_LOCATION',
    category: 'STOCK MANAGEMENT',
    subcategory: 'UPDATE STOCK LOCATION STATUS',
    controller: 'stockLocationController.updateStatus',
    service: 'stockLocationService.updateStockLocationStatus',
    operation: 'Activate or deactivate stock location',
  }),
  verifyToken,
  validate(stockLocationIdParamSchema, 'params'),
  validate(updateStockLocationStatusSchema, 'body'),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'STOCK_LOCATION',
    category: 'STOCK MANAGEMENT',
    subcategory: 'DELETE STOCK LOCATION',
    controller: 'stockLocationController.remove',
    service: 'stockLocationService.deleteStockLocation',
    operation: 'Delete unlinked stock location',
  }),
  verifyToken,
  validate(stockLocationIdParamSchema, 'params'),
  remove
);

export default router;
