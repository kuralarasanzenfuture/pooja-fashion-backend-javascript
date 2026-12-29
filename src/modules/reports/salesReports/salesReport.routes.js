import { Router } from 'express';
import {
  getDailySales,
  getMonthlySales,
  getSalesByProduct,
  getSalesByCategory,
  getSalesByBrand,
  getSalesByEmployee,
  getSalesByPayment,
} from './salesReport.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  baseReportQuerySchema,
  monthlyReportQuerySchema,
} from '../shared/reports.validation.js';

const router = Router();

router.get(
  '/daily',
  setApiContext({
    module: 'REPORTS',
    category: 'SALES REPORTS',
    subcategory: 'DAILY SALES REPORT',
    controller: 'salesReportController.getDailySales',
    service: 'salesReportService.getDailySalesReport',
    operation: 'Generate daily sales summary & return-adjusted register',
  }),
  verifyToken,
  validate(baseReportQuerySchema, 'query'),
  getDailySales
);

router.get(
  '/monthly',
  setApiContext({
    module: 'REPORTS',
    category: 'SALES REPORTS',
    subcategory: 'MONTHLY SALES REPORT',
    controller: 'salesReportController.getMonthlySales',
    service: 'salesReportService.getMonthlySalesReport',
    operation: 'Generate month-by-month sales and returns breakdown',
  }),
  verifyToken,
  validate(monthlyReportQuerySchema, 'query'),
  getMonthlySales
);

router.get(
  '/product',
  setApiContext({
    module: 'REPORTS',
    category: 'SALES REPORTS',
    subcategory: 'SALES BY PRODUCT',
    controller: 'salesReportController.getSalesByProduct',
    service: 'salesReportService.getSalesByProductReport',
    operation: 'Generate product-wise sales, returns, cost, and gross profit report',
  }),
  verifyToken,
  validate(baseReportQuerySchema, 'query'),
  getSalesByProduct
);

router.get(
  '/category',
  setApiContext({
    module: 'REPORTS',
    category: 'SALES REPORTS',
    subcategory: 'SALES BY CATEGORY',
    controller: 'salesReportController.getSalesByCategory',
    service: 'salesReportService.getSalesByCategoryReport',
    operation: 'Generate category-wise sales revenue and profit breakdown',
  }),
  verifyToken,
  validate(baseReportQuerySchema, 'query'),
  getSalesByCategory
);

router.get(
  '/brand',
  setApiContext({
    module: 'REPORTS',
    category: 'SALES REPORTS',
    subcategory: 'SALES BY BRAND',
    controller: 'salesReportController.getSalesByBrand',
    service: 'salesReportService.getSalesByBrandReport',
    operation: 'Generate brand-wise sales revenue and share breakdown',
  }),
  verifyToken,
  validate(baseReportQuerySchema, 'query'),
  getSalesByBrand
);

router.get(
  '/employee',
  setApiContext({
    module: 'REPORTS',
    category: 'SALES REPORTS',
    subcategory: 'SALES BY EMPLOYEE',
    controller: 'salesReportController.getSalesByEmployee',
    service: 'salesReportService.getSalesByEmployeeReport',
    operation: 'Generate cashier/staff sales performance report',
  }),
  verifyToken,
  validate(baseReportQuerySchema, 'query'),
  getSalesByEmployee
);

router.get(
  '/payment',
  setApiContext({
    module: 'REPORTS',
    category: 'SALES REPORTS',
    subcategory: 'SALES BY PAYMENT METHOD',
    controller: 'salesReportController.getSalesByPayment',
    service: 'salesReportService.getSalesByPaymentMethodReport',
    operation: 'Generate payment tender sales collections and refunds breakdown',
  }),
  verifyToken,
  validate(baseReportQuerySchema, 'query'),
  getSalesByPayment
);

export default router;
