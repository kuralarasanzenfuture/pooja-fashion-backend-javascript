import { Router } from 'express';
import {
  getOverview,
  getSummary,
  getOverdueInvoices,
  getMostPurchasedProducts,
  getTopSuppliers,
  getSupplierOutstanding,
  getSupplierAdvances,
  getSupplierPaymentHistory,
  getSupplierReturns,
} from './purchaseDashboard.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  purchaseDashboardOverviewQuerySchema,
  purchaseDashboardSummaryQuerySchema,
  purchaseDashboardListQuerySchema,
} from './purchaseDashboard.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'PURCHASE_DASHBOARD',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET PURCHASE DASHBOARD OVERVIEW',
    controller: 'purchaseDashboardController.getOverview',
    service: 'purchaseDashboardService.getPurchaseDashboardOverview',
    operation: 'Fetch complete purchase, payable, stock receipt, return and supplier analytics',
  }),
  verifyToken,
  validate(purchaseDashboardOverviewQuerySchema, 'query'),
  getOverview
);

router.get(
  '/overview',
  setApiContext({
    module: 'PURCHASE_DASHBOARD',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET PURCHASE DASHBOARD OVERVIEW',
    controller: 'purchaseDashboardController.getOverview',
    service: 'purchaseDashboardService.getPurchaseDashboardOverview',
    operation: 'Fetch complete purchase, payable, stock receipt, return and supplier analytics',
  }),
  verifyToken,
  validate(purchaseDashboardOverviewQuerySchema, 'query'),
  getOverview
);

router.get(
  '/summary',
  setApiContext({
    module: 'PURCHASE_DASHBOARD',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET PURCHASE DASHBOARD SUMMARY',
    controller: 'purchaseDashboardController.getSummary',
    service: 'purchaseDashboardService.getPurchaseDashboardSummary',
    operation: 'Fetch purchase totals, payables, pending/overdue bills, stock received & supplier counts',
  }),
  verifyToken,
  validate(purchaseDashboardSummaryQuerySchema, 'query'),
  getSummary
);

router.get(
  '/overdue-invoices',
  setApiContext({
    module: 'PURCHASE_DASHBOARD',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET OVERDUE PURCHASE INVOICES',
    controller: 'purchaseDashboardController.getOverdueInvoices',
    service: 'purchaseDashboardService.getOverduePurchaseInvoices',
    operation: 'Fetch overdue purchase invoices ordered by days overdue and balance due',
  }),
  verifyToken,
  validate(purchaseDashboardListQuerySchema, 'query'),
  getOverdueInvoices
);

router.get(
  '/top-products',
  setApiContext({
    module: 'PURCHASE_DASHBOARD',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET MOST PURCHASED PRODUCTS',
    controller: 'purchaseDashboardController.getMostPurchasedProducts',
    service: 'purchaseDashboardService.getMostPurchasedProducts',
    operation: 'Fetch most frequently purchased products with quantity and spend metrics',
  }),
  verifyToken,
  validate(purchaseDashboardListQuerySchema, 'query'),
  getMostPurchasedProducts
);

router.get(
  '/suppliers/top',
  setApiContext({
    module: 'PURCHASE_DASHBOARD',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET TOP SUPPLIERS BY PURCHASE VALUE',
    controller: 'purchaseDashboardController.getTopSuppliers',
    service: 'purchaseDashboardService.getTopSuppliersByPurchaseValue',
    operation: 'Fetch top suppliers ranked by purchase invoice value',
  }),
  verifyToken,
  validate(purchaseDashboardListQuerySchema, 'query'),
  getTopSuppliers
);

router.get(
  '/suppliers/outstanding',
  setApiContext({
    module: 'PURCHASE_DASHBOARD',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET SUPPLIER OUTSTANDING BALANCES',
    controller: 'purchaseDashboardController.getSupplierOutstanding',
    service: 'purchaseDashboardService.getSupplierOutstanding',
    operation: 'Fetch supplier payable balances and highest outstanding vendor',
  }),
  verifyToken,
  validate(purchaseDashboardListQuerySchema, 'query'),
  getSupplierOutstanding
);

router.get(
  '/suppliers/advances',
  setApiContext({
    module: 'PURCHASE_DASHBOARD',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET SUPPLIER ADVANCE PAYMENTS',
    controller: 'purchaseDashboardController.getSupplierAdvances',
    service: 'purchaseDashboardService.getSupplierAdvancePayments',
    operation: 'Fetch unallocated supplier payment vouchers and advance ledger balances',
  }),
  verifyToken,
  validate(purchaseDashboardListQuerySchema, 'query'),
  getSupplierAdvances
);

router.get(
  '/suppliers/payments',
  setApiContext({
    module: 'PURCHASE_DASHBOARD',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET SUPPLIER PAYMENT HISTORY',
    controller: 'purchaseDashboardController.getSupplierPaymentHistory',
    service: 'purchaseDashboardService.getSupplierPaymentHistory',
    operation: 'Fetch supplier payment history and allocation summary',
  }),
  verifyToken,
  validate(purchaseDashboardListQuerySchema, 'query'),
  getSupplierPaymentHistory
);

router.get(
  '/suppliers/returns',
  setApiContext({
    module: 'PURCHASE_DASHBOARD',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET SUPPLIER PURCHASE RETURNS',
    controller: 'purchaseDashboardController.getSupplierReturns',
    service: 'purchaseDashboardService.getSupplierWiseReturns',
    operation: 'Fetch supplier-wise purchase returns grouped by vendor and settlement type',
  }),
  verifyToken,
  validate(purchaseDashboardListQuerySchema, 'query'),
  getSupplierReturns
);

export default router;
