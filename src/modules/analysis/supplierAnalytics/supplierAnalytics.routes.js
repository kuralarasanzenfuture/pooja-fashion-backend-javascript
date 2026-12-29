import { Router } from 'express';
import {
  getSupplierOverview,
  getPerformance,
  getSpendAndPayables,
} from './supplierAnalytics.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { supplierAnalysisQuerySchema } from '../shared/analysis.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'ANALYSIS',
    category: 'SUPPLIER ANALYTICS',
    subcategory: 'SUPPLIER ANALYTICS OVERVIEW',
    controller: 'supplierAnalyticsController.getSupplierOverview',
    service: 'supplierAnalyticsService.getSupplierAnalyticsOverview',
    operation: 'Generate Supplier Analytics KPIs, scorecard, spend trends, groups, and AP aging',
  }),
  verifyToken,
  validate(supplierAnalysisQuerySchema, 'query'),
  getSupplierOverview
);

router.get(
  '/performance',
  setApiContext({
    module: 'ANALYSIS',
    category: 'SUPPLIER ANALYTICS',
    subcategory: 'SUPPLIER SCORECARD',
    controller: 'supplierAnalyticsController.getPerformance',
    service: 'supplierAnalyticsService.getSupplierPerformanceAnalytics',
    operation: 'Evaluate supplier quality acceptance, lead time, return rate, and vendor score',
  }),
  verifyToken,
  validate(supplierAnalysisQuerySchema, 'query'),
  getPerformance
);

router.get(
  '/spend-payables',
  setApiContext({
    module: 'ANALYSIS',
    category: 'SUPPLIER ANALYTICS',
    subcategory: 'SPEND TRENDS AND AP AGING',
    controller: 'supplierAnalyticsController.getSpendAndPayables',
    service: 'supplierAnalyticsService.getSupplierSpendAndPayablesAnalytics',
    operation: 'Analyze monthly procurement spend, payment disbursements, and unpaid invoice aging',
  }),
  verifyToken,
  validate(supplierAnalysisQuerySchema, 'query'),
  getSpendAndPayables
);

export default router;
