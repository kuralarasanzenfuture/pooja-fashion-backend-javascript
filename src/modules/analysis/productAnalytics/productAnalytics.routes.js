import { Router } from 'express';
import {
  getProductOverview,
  getAbcClassification,
  getAttributes,
  getReturnsAndDiscounts,
} from './productAnalytics.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { productAnalysisQuerySchema } from '../shared/analysis.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'ANALYSIS',
    category: 'PRODUCT ANALYTICS',
    subcategory: 'PRODUCT ANALYTICS OVERVIEW',
    controller: 'productAnalyticsController.getProductOverview',
    service: 'productAnalyticsService.getProductAnalyticsOverview',
    operation: 'Generate Product Analytics KPIs, ABC tiers, top performers, attributes, and return hotspots',
  }),
  verifyToken,
  validate(productAnalysisQuerySchema, 'query'),
  getProductOverview
);

router.get(
  '/abc',
  setApiContext({
    module: 'ANALYSIS',
    category: 'PRODUCT ANALYTICS',
    subcategory: 'ABC PARETO CLASSIFICATION',
    controller: 'productAnalyticsController.getAbcClassification',
    service: 'productAnalyticsService.getProductAbcAnalytics',
    operation: 'Compute Pareto A/B/C product revenue and margin classification',
  }),
  verifyToken,
  validate(productAnalysisQuerySchema, 'query'),
  getAbcClassification
);

router.get(
  '/attributes',
  setApiContext({
    module: 'ANALYSIS',
    category: 'PRODUCT ANALYTICS',
    subcategory: 'ATTRIBUTE MIX ANALYTICS',
    controller: 'productAnalyticsController.getAttributes',
    service: 'productAnalyticsService.getProductAttributesAnalytics',
    operation: 'Analyze product performance across categories, brands, colors, and materials',
  }),
  verifyToken,
  validate(productAnalysisQuerySchema, 'query'),
  getAttributes
);

router.get(
  '/returns-discounts',
  setApiContext({
    module: 'ANALYSIS',
    category: 'PRODUCT ANALYTICS',
    subcategory: 'RETURNS & DISCOUNT IMPACT',
    controller: 'productAnalyticsController.getReturnsAndDiscounts',
    service: 'productAnalyticsService.getProductReturnsAndDiscountsAnalytics',
    operation: 'Analyze product return reasons, dispositions, hotspots, and discount margin impact',
  }),
  verifyToken,
  validate(productAnalysisQuerySchema, 'query'),
  getReturnsAndDiscounts
);

export default router;
