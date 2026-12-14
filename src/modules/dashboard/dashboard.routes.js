import { Router } from 'express';
import {
  getOverview,
  getSummary,
  getDailySalesTrend,
  getMonthlySalesComparison,
  getSalesByPaymentMethod,
  getSalesByCategory,
} from './dashboard.controller.js';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validation.middleware.js';
import { setApiContext } from '../../middlewares/apiLogger.middleware.js';
import {
  dashboardOverviewQuerySchema,
  dashboardSummaryQuerySchema,
  dailySalesTrendQuerySchema,
  monthlyComparisonQuerySchema,
  categorySalesQuerySchema,
} from './dashboard.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'DASHBOARD',
    category: 'DASHBOARD ANALYTICS',
    subcategory: 'GET DASHBOARD OVERVIEW',
    controller: 'dashboardController.getOverview',
    service: 'dashboardService.getDashboardOverview',
    operation: 'Fetch complete sales KPIs and analytics charts',
  }),
  verifyToken,
  validate(dashboardOverviewQuerySchema, 'query'),
  getOverview
);

router.get(
  '/overview',
  setApiContext({
    module: 'DASHBOARD',
    category: 'DASHBOARD ANALYTICS',
    subcategory: 'GET DASHBOARD OVERVIEW',
    controller: 'dashboardController.getOverview',
    service: 'dashboardService.getDashboardOverview',
    operation: 'Fetch complete sales KPIs and analytics charts',
  }),
  verifyToken,
  validate(dashboardOverviewQuerySchema, 'query'),
  getOverview
);

router.get(
  '/summary',
  setApiContext({
    module: 'DASHBOARD',
    category: 'DASHBOARD ANALYTICS',
    subcategory: 'GET SALES KPI SUMMARY',
    controller: 'dashboardController.getSummary',
    service: 'dashboardService.getDashboardSummary',
    operation: 'Fetch today/yesterday/week/month/year sales, growth, returns, ABV & invoices',
  }),
  verifyToken,
  validate(dashboardSummaryQuerySchema, 'query'),
  getSummary
);

router.get(
  '/charts/daily-sales-trend',
  setApiContext({
    module: 'DASHBOARD',
    category: 'DASHBOARD ANALYTICS',
    subcategory: 'DAILY SALES TREND CHART',
    controller: 'dashboardController.getDailySalesTrend',
    service: 'dashboardService.getDailySalesTrend',
    operation: 'Fetch daily sales trend series with invoice counts, returns & net sales',
  }),
  verifyToken,
  validate(dailySalesTrendQuerySchema, 'query'),
  getDailySalesTrend
);

router.get(
  '/charts/monthly-sales-comparison',
  setApiContext({
    module: 'DASHBOARD',
    category: 'DASHBOARD ANALYTICS',
    subcategory: 'MONTHLY SALES COMPARISON CHART',
    controller: 'dashboardController.getMonthlySalesComparison',
    service: 'dashboardService.getMonthlySalesComparison',
    operation: 'Compare current year vs previous year monthly sales across Jan-Dec',
  }),
  verifyToken,
  validate(monthlyComparisonQuerySchema, 'query'),
  getMonthlySalesComparison
);

router.get(
  '/charts/sales-by-payment-method',
  setApiContext({
    module: 'DASHBOARD',
    category: 'DASHBOARD ANALYTICS',
    subcategory: 'PAYMENT METHOD BREAKDOWN CHART',
    controller: 'dashboardController.getSalesByPaymentMethod',
    service: 'dashboardService.getSalesByPaymentMethod',
    operation: 'Fetch sales split across payment methods (Cash, UPI, Card, Bank, Credit)',
  }),
  verifyToken,
  validate(dashboardSummaryQuerySchema, 'query'),
  getSalesByPaymentMethod
);

router.get(
  '/charts/sales-by-category',
  setApiContext({
    module: 'DASHBOARD',
    category: 'DASHBOARD ANALYTICS',
    subcategory: 'CATEGORY SALES BREAKDOWN CHART',
    controller: 'dashboardController.getSalesByCategory',
    service: 'dashboardService.getSalesByCategory',
    operation: 'Fetch category-wise apparel & footwear sales breakdown',
  }),
  verifyToken,
  validate(categorySalesQuerySchema, 'query'),
  getSalesByCategory
);

export default router;
