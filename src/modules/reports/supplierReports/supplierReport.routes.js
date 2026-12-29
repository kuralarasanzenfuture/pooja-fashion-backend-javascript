import { Router } from 'express';
import {
  getSupplierPurchases,
  getSupplierDue,
  getSupplierStatements,
} from './supplierReport.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  baseReportQuerySchema,
  customerSupplierDueQuerySchema,
  statementReportQuerySchema,
} from '../shared/reports.validation.js';

const router = Router();

router.get(
  '/purchases',
  setApiContext({
    module: 'REPORTS',
    category: 'SUPPLIER REPORTS',
    subcategory: 'SUPPLIER PURCHASES REPORT',
    controller: 'supplierReportController.getSupplierPurchases',
    service: 'supplierReportService.getSupplierPurchasesReport',
    operation: 'Generate supplier-wise purchase orders, invoices, and returns summary',
  }),
  verifyToken,
  validate(baseReportQuerySchema, 'query'),
  getSupplierPurchases
);

router.get(
  '/due',
  setApiContext({
    module: 'REPORTS',
    category: 'SUPPLIER REPORTS',
    subcategory: 'SUPPLIER DUE REPORT',
    controller: 'supplierReportController.getSupplierDue',
    service: 'supplierReportService.getSupplierDueReport',
    operation: 'Generate supplier outstanding payables and credit limit report',
  }),
  verifyToken,
  validate(customerSupplierDueQuerySchema, 'query'),
  getSupplierDue
);

router.get(
  '/statements',
  setApiContext({
    module: 'REPORTS',
    category: 'SUPPLIER REPORTS',
    subcategory: 'SUPPLIER STATEMENTS REPORT',
    controller: 'supplierReportController.getSupplierStatements',
    service: 'supplierReportService.getSupplierStatementsReport',
    operation: 'Generate supplier ledger statement with opening/running/closing payable balance',
  }),
  verifyToken,
  validate(statementReportQuerySchema, 'query'),
  getSupplierStatements
);

export default router;
