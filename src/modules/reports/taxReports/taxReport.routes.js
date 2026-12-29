import { Router } from 'express';
import {
  getTaxSummary,
  getGstSales,
  getGstPurchases,
  getTaxCollection,
} from './taxReport.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  baseReportQuerySchema,
  gstReportQuerySchema,
} from '../shared/reports.validation.js';

const router = Router();

router.get(
  '/summary',
  setApiContext({
    module: 'REPORTS',
    category: 'TAX REPORTS',
    subcategory: 'TAX SUMMARY REPORT',
    controller: 'taxReportController.getTaxSummary',
    service: 'taxReportService.getTaxSummaryReport',
    operation: 'Generate output GST vs input GST credit and net tax liability summary',
  }),
  verifyToken,
  validate(baseReportQuerySchema, 'query'),
  getTaxSummary
);

router.get(
  '/gst-sales',
  setApiContext({
    module: 'REPORTS',
    category: 'TAX REPORTS',
    subcategory: 'GST SALES REPORT',
    controller: 'taxReportController.getGstSales',
    service: 'taxReportService.getGstSalesReport',
    operation: 'Generate invoice-level GSTR-1 GST sales register (B2B/B2C)',
  }),
  verifyToken,
  validate(gstReportQuerySchema, 'query'),
  getGstSales
);

router.get(
  '/gst-purchases',
  setApiContext({
    module: 'REPORTS',
    category: 'TAX REPORTS',
    subcategory: 'GST PURCHASES REPORT',
    controller: 'taxReportController.getGstPurchases',
    service: 'taxReportService.getGstPurchasesReport',
    operation: 'Generate supplier invoice GSTR-2/3B input tax credit register',
  }),
  verifyToken,
  validate(gstReportQuerySchema, 'query'),
  getGstPurchases
);

router.get(
  '/collection',
  setApiContext({
    module: 'REPORTS',
    category: 'TAX REPORTS',
    subcategory: 'TAX COLLECTION REPORT',
    controller: 'taxReportController.getTaxCollection',
    service: 'taxReportService.getTaxCollectionReport',
    operation: 'Generate GST slab-wise and daily tax collection breakdown',
  }),
  verifyToken,
  validate(baseReportQuerySchema, 'query'),
  getTaxCollection
);

export default router;
