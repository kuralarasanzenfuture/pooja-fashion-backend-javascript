import { Router } from 'express';
import {
  getSummary,
  getBySupplier,
  getByProduct,
  getReturns,
} from './purchaseReport.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  baseReportQuerySchema,
  purchaseReturnsReportQuerySchema,
} from '../shared/reports.validation.js';

const router = Router();

router.get(
  '/summary',
  setApiContext({
    module: 'REPORTS',
    category: 'PURCHASE REPORTS',
    subcategory: 'PURCHASE SUMMARY REPORT',
    controller: 'purchaseReportController.getSummary',
    service: 'purchaseReportService.getPurchaseSummaryReport',
    operation: 'Generate purchase summary covering POs, GRNs, invoices, payments, and returns',
  }),
  verifyToken,
  validate(baseReportQuerySchema, 'query'),
  getSummary
);

router.get(
  '/supplier',
  setApiContext({
    module: 'REPORTS',
    category: 'PURCHASE REPORTS',
    subcategory: 'PURCHASE BY SUPPLIER',
    controller: 'purchaseReportController.getBySupplier',
    service: 'purchaseReportService.getPurchaseBySupplierReport',
    operation: 'Generate supplier-wise purchase volume, returns, and payments report',
  }),
  verifyToken,
  validate(baseReportQuerySchema, 'query'),
  getBySupplier
);

router.get(
  '/product',
  setApiContext({
    module: 'REPORTS',
    category: 'PURCHASE REPORTS',
    subcategory: 'PURCHASE BY PRODUCT',
    controller: 'purchaseReportController.getByProduct',
    service: 'purchaseReportService.getPurchaseByProductReport',
    operation: 'Generate product-wise purchase quantities, average costs, and tax report',
  }),
  verifyToken,
  validate(baseReportQuerySchema, 'query'),
  getByProduct
);

router.get(
  '/returns',
  setApiContext({
    module: 'REPORTS',
    category: 'PURCHASE REPORTS',
    subcategory: 'PURCHASE RETURNS REPORT',
    controller: 'purchaseReportController.getReturns',
    service: 'purchaseReportService.getPurchaseReturnsReport',
    operation: 'Generate supplier purchase returns register',
  }),
  verifyToken,
  validate(purchaseReturnsReportQuerySchema, 'query'),
  getReturns
);

export default router;
