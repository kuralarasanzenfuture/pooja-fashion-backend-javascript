import { Router } from 'express';
import {
  getAll,
  getOutstandingReport,
  getSupplierBalance,
  getStatement,
  getById,
  create,
  recordPayment,
  reverse,
} from './supplierTransaction.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { supplierIdParamSchema } from '../shared/supplierManagement.validation.js';
import {
  supplierTransactionIdParamSchema,
  createSupplierTransactionSchema,
  recordSupplierPaymentSchema,
  reverseSupplierTransactionSchema,
  getSupplierTransactionsQuerySchema,
  getSupplierStatementQuerySchema,
  getSupplierOutstandingQuerySchema,
} from './supplierTransaction.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'SUPPLIER_TRANSACTION',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'LIST SUPPLIER TRANSACTIONS',
    controller: 'supplierTransactionController.getAll',
    service: 'supplierTransactionService.getSupplierTransactions',
    operation: 'List supplier ledger transactions with filters and pagination',
  }),
  verifyToken,
  validate(getSupplierTransactionsQuerySchema, 'query'),
  getAll
);

router.get(
  '/outstanding',
  setApiContext({
    module: 'SUPPLIER_TRANSACTION',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'SUPPLIER OUTSTANDING PAYABLE REPORT',
    controller: 'supplierTransactionController.getOutstandingReport',
    service: 'supplierTransactionService.getOutstandingReport',
    operation: 'Calculate real-time supplier outstanding payables (Credit - Debit) from ledger',
  }),
  verifyToken,
  validate(getSupplierOutstandingQuerySchema, 'query'),
  getOutstandingReport
);

router.get(
  '/payables',
  setApiContext({
    module: 'SUPPLIER_TRANSACTION',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'SUPPLIER PAYABLES REPORT',
    controller: 'supplierTransactionController.getOutstandingReport',
    service: 'supplierTransactionService.getOutstandingReport',
    operation: 'Calculate real-time supplier payable balances (Credit - Debit) from ledger',
  }),
  verifyToken,
  validate(getSupplierOutstandingQuerySchema, 'query'),
  getOutstandingReport
);

router.get(
  '/statement/:supplierId',
  setApiContext({
    module: 'SUPPLIER_TRANSACTION',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'SUPPLIER LEDGER STATEMENT',
    controller: 'supplierTransactionController.getStatement',
    service: 'supplierTransactionService.getSupplierStatement',
    operation: 'Generate chronological supplier statement with running payable balance',
  }),
  verifyToken,
  validate(supplierIdParamSchema, 'params'),
  validate(getSupplierStatementQuerySchema, 'query'),
  getStatement
);

router.get(
  '/supplier/:supplierId/statement',
  setApiContext({
    module: 'SUPPLIER_TRANSACTION',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'SUPPLIER LEDGER STATEMENT',
    controller: 'supplierTransactionController.getStatement',
    service: 'supplierTransactionService.getSupplierStatement',
    operation: 'Generate chronological supplier statement with running payable balance',
  }),
  verifyToken,
  validate(supplierIdParamSchema, 'params'),
  validate(getSupplierStatementQuerySchema, 'query'),
  getStatement
);

router.get(
  '/supplier/:supplierId/balance',
  setApiContext({
    module: 'SUPPLIER_TRANSACTION',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'SUPPLIER REAL-TIME BALANCE',
    controller: 'supplierTransactionController.getSupplierBalance',
    service: 'supplierTransactionService.getSupplierBalance',
    operation: 'Compute real-time supplier debit, credit, and outstanding payable balance',
  }),
  verifyToken,
  validate(supplierIdParamSchema, 'params'),
  getSupplierBalance
);

router.get(
  '/:id',
  setApiContext({
    module: 'SUPPLIER_TRANSACTION',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'GET SUPPLIER TRANSACTION BY ID',
    controller: 'supplierTransactionController.getById',
    service: 'supplierTransactionService.getSupplierTransactionById',
    operation: 'Fetch single supplier ledger transaction by ID',
  }),
  verifyToken,
  validate(supplierTransactionIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'SUPPLIER_TRANSACTION',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'POST SUPPLIER TRANSACTION',
    controller: 'supplierTransactionController.create',
    service: 'supplierTransactionService.createSupplierTransaction',
    operation: 'Post immutable supplier debit/credit ledger transaction',
  }),
  verifyToken,
  validate(createSupplierTransactionSchema, 'body'),
  create
);

router.post(
  '/payment',
  setApiContext({
    module: 'SUPPLIER_TRANSACTION',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'RECORD SUPPLIER PAYMENT',
    controller: 'supplierTransactionController.recordPayment',
    service: 'supplierTransactionService.recordSupplierPayment',
    operation: 'Post supplier payment debit ledger entry inside transaction',
  }),
  verifyToken,
  validate(recordSupplierPaymentSchema, 'body'),
  recordPayment
);

router.post(
  '/:id/reverse',
  setApiContext({
    module: 'SUPPLIER_TRANSACTION',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'REVERSE SUPPLIER TRANSACTION',
    controller: 'supplierTransactionController.reverse',
    service: 'supplierTransactionService.reverseSupplierTransaction',
    operation: 'Create offsetting reversal entry for immutable supplier ledger transaction',
  }),
  verifyToken,
  validate(supplierTransactionIdParamSchema, 'params'),
  validate(reverseSupplierTransactionSchema, 'body'),
  reverse
);

export default router;

