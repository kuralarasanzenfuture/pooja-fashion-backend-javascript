import { Router } from 'express';
import {
  getProfitOverview,
  getMargins,
  getTrendsAndBranches,
} from './profitAnalytics.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { profitAnalysisQuerySchema } from '../shared/analysis.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'ANALYSIS',
    category: 'PROFIT ANALYTICS',
    subcategory: 'PROFIT ANALYTICS OVERVIEW',
    controller: 'profitAnalyticsController.getProfitOverview',
    service: 'profitAnalyticsService.getProfitAnalyticsOverview',
    operation: 'Generate Profit Analytics KPIs, margin %, markup %, trends, and category/product profit',
  }),
  verifyToken,
  validate(profitAnalysisQuerySchema, 'query'),
  getProfitOverview
);

router.get(
  '/margins',
  setApiContext({
    module: 'ANALYSIS',
    category: 'PROFIT ANALYTICS',
    subcategory: 'MARGIN BREAKDOWN',
    controller: 'profitAnalyticsController.getMargins',
    service: 'profitAnalyticsService.getProfitMarginsAnalytics',
    operation: 'Analyze gross margin %, markup %, and discount erosion across categories, brands, and SKUs',
  }),
  verifyToken,
  validate(profitAnalysisQuerySchema, 'query'),
  getMargins
);

router.get(
  '/trends-branches',
  setApiContext({
    module: 'ANALYSIS',
    category: 'PROFIT ANALYTICS',
    subcategory: 'PROFIT TRENDS AND BRANCHES',
    controller: 'profitAnalyticsController.getTrendsAndBranches',
    service: 'profitAnalyticsService.getProfitTrendsAndBranchesAnalytics',
    operation: 'Analyze profit trends over time and branch-level profitability contribution',
  }),
  verifyToken,
  validate(profitAnalysisQuerySchema, 'query'),
  getTrendsAndBranches
);

export default router;
