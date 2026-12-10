import { Router } from 'express';
import {
  getAll,
  getSummary,
  getLowStock,
  getByLocation,
  getByVariant,
  getById,
} from './stockBalance.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  stockLocationIdParamSchema,
  variantIdParamSchema,
} from '../shared/stockManagement.validation.js';
import {
  stockBalanceIdParamSchema,
  getStockBalancesQuerySchema,
  getStockBalanceSummaryQuerySchema,
  getLowStockQuerySchema,
} from './stockBalance.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'STOCK_BALANCE',
    category: 'STOCK MANAGEMENT',
    subcategory: 'LIST STOCK BALANCES',
    controller: 'stockBalanceController.getAll',
    service: 'stockBalanceService.getStockBalances',
    operation: 'List live stock on hand, reserved, available, and average cost per location & variant',
  }),
  verifyToken,
  validate(getStockBalancesQuerySchema, 'query'),
  getAll
);

router.get(
  '/summary',
  setApiContext({
    module: 'STOCK_BALANCE',
    category: 'STOCK MANAGEMENT',
    subcategory: 'GET STOCK VALUATION SUMMARY',
    controller: 'stockBalanceController.getSummary',
    service: 'stockBalanceService.getStockBalanceSummary',
    operation: 'Aggregate live stock quantity and inventory valuation',
  }),
  verifyToken,
  validate(getStockBalanceSummaryQuerySchema, 'query'),
  getSummary
);

router.get(
  '/low-stock',
  setApiContext({
    module: 'STOCK_BALANCE',
    category: 'STOCK MANAGEMENT',
    subcategory: 'GET LOW STOCK REPORT',
    controller: 'stockBalanceController.getLowStock',
    service: 'stockBalanceService.getLowStockReport',
    operation: 'Identify variants with available quantity at or below threshold',
  }),
  verifyToken,
  validate(getLowStockQuerySchema, 'query'),
  getLowStock
);

router.get(
  '/location/:locationId',
  setApiContext({
    module: 'STOCK_BALANCE',
    category: 'STOCK MANAGEMENT',
    subcategory: 'GET BALANCES BY LOCATION',
    controller: 'stockBalanceController.getByLocation',
    service: 'stockBalanceService.getStockBalancesByLocation',
    operation: 'Fetch all stock balances at a stock location',
  }),
  verifyToken,
  validate(stockLocationIdParamSchema, 'params'),
  getByLocation
);

router.get(
  '/variant/:variantId',
  setApiContext({
    module: 'STOCK_BALANCE',
    category: 'STOCK MANAGEMENT',
    subcategory: 'GET BALANCES BY VARIANT',
    controller: 'stockBalanceController.getByVariant',
    service: 'stockBalanceService.getStockBalancesByVariant',
    operation: 'Fetch variant stock availability across all locations',
  }),
  verifyToken,
  validate(variantIdParamSchema, 'params'),
  getByVariant
);

router.get(
  '/:id',
  setApiContext({
    module: 'STOCK_BALANCE',
    category: 'STOCK MANAGEMENT',
    subcategory: 'GET STOCK BALANCE BY ID',
    controller: 'stockBalanceController.getById',
    service: 'stockBalanceService.getStockBalanceById',
    operation: 'Fetch single stock balance record by ID',
  }),
  verifyToken,
  validate(stockBalanceIdParamSchema, 'params'),
  getById
);

export default router;
