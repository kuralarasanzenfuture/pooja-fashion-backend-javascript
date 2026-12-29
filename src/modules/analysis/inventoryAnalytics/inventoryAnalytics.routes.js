import { Router } from 'express';
import {
  getInventoryOverview,
  getTurnover,
  getHealthAndAging,
} from './inventoryAnalytics.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { inventoryAnalysisQuerySchema } from '../shared/analysis.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'ANALYSIS',
    category: 'INVENTORY ANALYTICS',
    subcategory: 'INVENTORY ANALYTICS OVERVIEW',
    controller: 'inventoryAnalyticsController.getInventoryOverview',
    service: 'inventoryAnalyticsService.getInventoryAnalyticsOverview',
    operation: 'Generate Inventory Analytics KPIs, turnover, stock health, aging, and locations',
  }),
  verifyToken,
  validate(inventoryAnalysisQuerySchema, 'query'),
  getInventoryOverview
);

router.get(
  '/turnover',
  setApiContext({
    module: 'ANALYSIS',
    category: 'INVENTORY ANALYTICS',
    subcategory: 'INVENTORY TURNOVER',
    controller: 'inventoryAnalyticsController.getTurnover',
    service: 'inventoryAnalyticsService.getInventoryTurnoverAnalytics',
    operation: 'Analyze product inventory turnover ratio, sell-through rate, and days of cover',
  }),
  verifyToken,
  validate(inventoryAnalysisQuerySchema, 'query'),
  getTurnover
);

router.get(
  '/health-aging',
  setApiContext({
    module: 'ANALYSIS',
    category: 'INVENTORY ANALYTICS',
    subcategory: 'STOCK HEALTH AND AGING',
    controller: 'inventoryAnalyticsController.getHealthAndAging',
    service: 'inventoryAnalyticsService.getInventoryHealthAndAgingAnalytics',
    operation: 'Analyze stock health buckets, stock aging days, and location utilization',
  }),
  verifyToken,
  validate(inventoryAnalysisQuerySchema, 'query'),
  getHealthAndAging
);

export default router;
