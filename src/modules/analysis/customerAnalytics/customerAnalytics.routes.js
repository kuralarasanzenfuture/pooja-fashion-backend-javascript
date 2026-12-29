import { Router } from 'express';
import {
  getCustomerOverview,
  getSegments,
  getRetentionAndRisk,
} from './customerAnalytics.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { customerAnalysisQuerySchema } from '../shared/analysis.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'ANALYSIS',
    category: 'CUSTOMER ANALYTICS',
    subcategory: 'CUSTOMER ANALYTICS OVERVIEW',
    controller: 'customerAnalyticsController.getCustomerOverview',
    service: 'customerAnalyticsService.getCustomerAnalyticsOverview',
    operation: 'Generate Customer Analytics KPIs, RFM segments, acquisition trends, and top buyers',
  }),
  verifyToken,
  validate(customerAnalysisQuerySchema, 'query'),
  getCustomerOverview
);

router.get(
  '/segments',
  setApiContext({
    module: 'ANALYSIS',
    category: 'CUSTOMER ANALYTICS',
    subcategory: 'CUSTOMER SEGMENTATION',
    controller: 'customerAnalyticsController.getSegments',
    service: 'customerAnalyticsService.getCustomerSegmentsAnalytics',
    operation: 'Analyze customer RFM segments and Retail/Wholesale group revenue share',
  }),
  verifyToken,
  validate(customerAnalysisQuerySchema, 'query'),
  getSegments
);

router.get(
  '/retention-risk',
  setApiContext({
    module: 'ANALYSIS',
    category: 'CUSTOMER ANALYTICS',
    subcategory: 'RETENTION AND CREDIT RISK',
    controller: 'customerAnalyticsController.getRetentionAndRisk',
    service: 'customerAnalyticsService.getCustomerRetentionAndRiskAnalytics',
    operation: 'Analyze repeat buyer retention, inactive churn risk, and credit limit utilization',
  }),
  verifyToken,
  validate(customerAnalysisQuerySchema, 'query'),
  getRetentionAndRisk
);

export default router;
