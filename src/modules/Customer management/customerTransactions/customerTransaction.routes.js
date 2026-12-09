import { Router } from 'express';
import {
  getAll,
  getOutstandingReport,
  getCustomerBalance,
  getStatement,
  getById,
  create,
  reverse,
} from './customerTransaction.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { customerIdParamSchema } from '../shared/customerManagement.validation.js';
import {
  customerTransactionIdParamSchema,
  createCustomerTransactionSchema,
  reverseCustomerTransactionSchema,
  getCustomerTransactionsQuerySchema,
  getCustomerStatementQuerySchema,
  getCustomerOutstandingQuerySchema,
} from './customerTransaction.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'CUSTOMER_TRANSACTION',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'LIST CUSTOMER TRANSACTIONS',
    controller: 'customerTransactionController.getAll',
    service: 'customerTransactionService.getCustomerTransactions',
    operation: 'List customer ledger transactions with filters and pagination',
  }),
  verifyToken,
  validate(getCustomerTransactionsQuerySchema, 'query'),
  getAll
);

router.get(
  '/outstanding',
  setApiContext({
    module: 'CUSTOMER_TRANSACTION',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'CUSTOMER OUTSTANDING REPORT',
    controller: 'customerTransactionController.getOutstandingReport',
    service: 'customerTransactionService.getOutstandingReport',
    operation: 'Calculate real-time customer outstanding balances from ledger',
  }),
  verifyToken,
  validate(getCustomerOutstandingQuerySchema, 'query'),
  getOutstandingReport
);

router.get(
  '/statement/:customerId',
  setApiContext({
    module: 'CUSTOMER_TRANSACTION',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'CUSTOMER LEDGER STATEMENT',
    controller: 'customerTransactionController.getStatement',
    service: 'customerTransactionService.getCustomerStatement',
    operation: 'Generate chronological customer statement with running balance',
  }),
  verifyToken,
  validate(customerIdParamSchema, 'params'),
  validate(getCustomerStatementQuerySchema, 'query'),
  getStatement
);

router.get(
  '/customer/:customerId/statement',
  setApiContext({
    module: 'CUSTOMER_TRANSACTION',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'CUSTOMER LEDGER STATEMENT',
    controller: 'customerTransactionController.getStatement',
    service: 'customerTransactionService.getCustomerStatement',
    operation: 'Generate chronological customer statement with running balance',
  }),
  verifyToken,
  validate(customerIdParamSchema, 'params'),
  validate(getCustomerStatementQuerySchema, 'query'),
  getStatement
);

router.get(
  '/customer/:customerId/balance',
  setApiContext({
    module: 'CUSTOMER_TRANSACTION',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'CUSTOMER REAL-TIME BALANCE',
    controller: 'customerTransactionController.getCustomerBalance',
    service: 'customerTransactionService.getCustomerBalance',
    operation: 'Compute real-time customer debit, credit, and outstanding balance',
  }),
  verifyToken,
  validate(customerIdParamSchema, 'params'),
  getCustomerBalance
);

router.get(
  '/:id',
  setApiContext({
    module: 'CUSTOMER_TRANSACTION',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET CUSTOMER TRANSACTION BY ID',
    controller: 'customerTransactionController.getById',
    service: 'customerTransactionService.getCustomerTransactionById',
    operation: 'Fetch posted customer ledger transaction by ID',
  }),
  verifyToken,
  validate(customerTransactionIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'CUSTOMER_TRANSACTION',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'POST CUSTOMER TRANSACTION',
    controller: 'customerTransactionController.create',
    service: 'customerTransactionService.createCustomerTransaction',
    operation: 'Post immutable debit or credit ledger entry for customer',
  }),
  verifyToken,
  validate(createCustomerTransactionSchema, 'body'),
  create
);

router.post(
  '/:id/reverse',
  setApiContext({
    module: 'CUSTOMER_TRANSACTION',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'REVERSE CUSTOMER TRANSACTION',
    controller: 'customerTransactionController.reverse',
    service: 'customerTransactionService.reverseCustomerTransaction',
    operation: 'Post offsetting reversal entry against posted ledger transaction',
  }),
  verifyToken,
  validate(customerTransactionIdParamSchema, 'params'),
  validate(reverseCustomerTransactionSchema, 'body'),
  reverse
);

export default router;

