import { Router } from 'express';
import {
  getCurrentStock,
  getStockMovement,
  getStockValuation,
  getLowStock,
  getDeadStock,
  getFastMoving,
  getSlowMoving,
} from './inventoryReport.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  inventoryCurrentQuerySchema,
  inventoryMovementQuerySchema,
  inventoryValuationQuerySchema,
  inventoryLowStockQuerySchema,
  inventoryVelocityQuerySchema,
} from '../shared/reports.validation.js';

const router = Router();

router.get(
  '/current',
  setApiContext({
    module: 'REPORTS',
    category: 'INVENTORY REPORTS',
    subcategory: 'CURRENT STOCK REPORT',
    controller: 'inventoryReportController.getCurrentStock',
    service: 'inventoryReportService.getCurrentStockReport',
    operation: 'Generate current stock on hand, reserved, and available quantities by location',
  }),
  verifyToken,
  validate(inventoryCurrentQuerySchema, 'query'),
  getCurrentStock
);

router.get(
  '/movement',
  setApiContext({
    module: 'REPORTS',
    category: 'INVENTORY REPORTS',
    subcategory: 'STOCK MOVEMENT REPORT',
    controller: 'inventoryReportController.getStockMovement',
    service: 'inventoryReportService.getStockMovementReport',
    operation: 'Generate stock movement ledger report filtered by date, location, and type',
  }),
  verifyToken,
  validate(inventoryMovementQuerySchema, 'query'),
  getStockMovement
);

router.get(
  '/valuation',
  setApiContext({
    module: 'REPORTS',
    category: 'INVENTORY REPORTS',
    subcategory: 'STOCK VALUATION REPORT',
    controller: 'inventoryReportController.getStockValuation',
    service: 'inventoryReportService.getStockValuationReport',
    operation: 'Generate inventory cost vs retail valuation and margin potential report',
  }),
  verifyToken,
  validate(inventoryValuationQuerySchema, 'query'),
  getStockValuation
);

router.get(
  '/low',
  setApiContext({
    module: 'REPORTS',
    category: 'INVENTORY REPORTS',
    subcategory: 'LOW STOCK REPORT',
    controller: 'inventoryReportController.getLowStock',
    service: 'inventoryReportService.getLowStockReport',
    operation: 'Identify out-of-stock and low-stock product variants below threshold',
  }),
  verifyToken,
  validate(inventoryLowStockQuerySchema, 'query'),
  getLowStock
);

router.get(
  '/dead',
  setApiContext({
    module: 'REPORTS',
    category: 'INVENTORY REPORTS',
    subcategory: 'DEAD STOCK REPORT',
    controller: 'inventoryReportController.getDeadStock',
    service: 'inventoryReportService.getDeadStockReport',
    operation: 'Identify stocked variants with zero sales in lookback window',
  }),
  verifyToken,
  validate(inventoryVelocityQuerySchema, 'query'),
  getDeadStock
);

router.get(
  '/fast',
  setApiContext({
    module: 'REPORTS',
    category: 'INVENTORY REPORTS',
    subcategory: 'FAST MOVING PRODUCTS',
    controller: 'inventoryReportController.getFastMoving',
    service: 'inventoryReportService.getFastMovingReport',
    operation: 'Rank top-selling products by units sold and daily velocity',
  }),
  verifyToken,
  validate(inventoryVelocityQuerySchema, 'query'),
  getFastMoving
);

router.get(
  '/slow',
  setApiContext({
    module: 'REPORTS',
    category: 'INVENTORY REPORTS',
    subcategory: 'SLOW MOVING PRODUCTS',
    controller: 'inventoryReportController.getSlowMoving',
    service: 'inventoryReportService.getSlowMovingReport',
    operation: 'Identify stocked products with low sales velocity',
  }),
  verifyToken,
  validate(inventoryVelocityQuerySchema, 'query'),
  getSlowMoving
);

export default router;
