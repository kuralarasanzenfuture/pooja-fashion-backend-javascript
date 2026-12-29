import { Router } from 'express';
import {
  getSalesOverview,
  getSalesTrends,
  getPeakHours,
  getChannels,
} from './salesAnalytics.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { salesAnalysisQuerySchema } from '../shared/analysis.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'ANALYSIS',
    category: 'SALES ANALYTICS',
    subcategory: 'SALES ANALYTICS OVERVIEW',
    controller: 'salesAnalyticsController.getSalesOverview',
    service: 'salesAnalyticsService.getSalesAnalyticsOverview',
    operation: 'Generate complete Sales Analytics KPIs, period growth, trends, peak hours, and channels',
  }),
  verifyToken,
  validate(salesAnalysisQuerySchema, 'query'),
  getSalesOverview
);

router.get(
  '/trends',
  setApiContext({
    module: 'ANALYSIS',
    category: 'SALES ANALYTICS',
    subcategory: 'SALES TREND SERIES',
    controller: 'salesAnalyticsController.getSalesTrends',
    service: 'salesAnalyticsService.getSalesTrendsAnalytics',
    operation: 'Generate sales trend time-series by day, week, or month with period growth',
  }),
  verifyToken,
  validate(salesAnalysisQuerySchema, 'query'),
  getSalesTrends
);

router.get(
  '/peak-hours',
  setApiContext({
    module: 'ANALYSIS',
    category: 'SALES ANALYTICS',
    subcategory: 'PEAK HOURS HEATMAP',
    controller: 'salesAnalyticsController.getPeakHours',
    service: 'salesAnalyticsService.getSalesPeakHoursAnalytics',
    operation: 'Analyze store peak billing hours (0-23) and weekday sales volume',
  }),
  verifyToken,
  validate(salesAnalysisQuerySchema, 'query'),
  getPeakHours
);

router.get(
  '/channels',
  setApiContext({
    module: 'ANALYSIS',
    category: 'SALES ANALYTICS',
    subcategory: 'CHANNELS AND BRANCHES',
    controller: 'salesAnalyticsController.getChannels',
    service: 'salesAnalyticsService.getSalesChannelsAnalytics',
    operation: 'Compare POS vs tax invoice channels, registers, payment tenders, and branches',
  }),
  verifyToken,
  validate(salesAnalysisQuerySchema, 'query'),
  getChannels
);

export default router;
