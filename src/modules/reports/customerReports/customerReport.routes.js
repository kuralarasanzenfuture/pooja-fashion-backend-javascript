import { Router } from 'express';
import {
  getCustomerSales,
  getCustomerDue,
  getCustomerStatements,
} from './customerReport.controller.js';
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
  '/sales',
  setApiContext({
    module: 'REPORTS',
    category: 'CUSTOMER REPORTS',
    subcategory: 'CUSTOMER SALES REPORT',
    controller: 'customerReportController.getCustomerSales',
    service: 'customerReportService.getCustomerSalesReport',
    operation: 'Generate customer-wise sales, returns, paid, and due summary',
  }),
  verifyToken,
  validate(baseReportQuerySchema, 'query'),
  getCustomerSales
);

router.get(
  '/due',
  setApiContext({
    module: 'REPORTS',
    category: 'CUSTOMER REPORTS',
    subcategory: 'CUSTOMER DUE REPORT',
    controller: 'customerReportController.getCustomerDue',
    service: 'customerReportService.getCustomerDueReport',
    operation: 'Generate customer outstanding receivables and credit limit report',
  }),
  verifyToken,
  validate(customerSupplierDueQuerySchema, 'query'),
  getCustomerDue
);

router.get(
  '/statements',
  setApiContext({
    module: 'REPORTS',
    category: 'CUSTOMER REPORTS',
    subcategory: 'CUSTOMER STATEMENTS REPORT',
    controller: 'customerReportController.getCustomerStatements',
    service: 'customerReportService.getCustomerStatementsReport',
    operation: 'Generate customer ledger statement with opening/running/closing balance',
  }),
  verifyToken,
  validate(statementReportQuerySchema, 'query'),
  getCustomerStatements
);

export default router;
