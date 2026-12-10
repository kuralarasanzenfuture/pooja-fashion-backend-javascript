import { Router } from 'express';
import {
  getAll,
  getStats,
  getBySupplier,
  getAllocations,
  getById,
  create,
  post,
  cancel,
  remove,
} from './purchasePayment.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { supplierIdParamSchema } from '../shared/purchaseManagement.validation.js';
import {
  purchasePaymentIdParamSchema,
  createPurchasePaymentSchema,
  postPurchasePaymentSchema,
  getPurchasePaymentsQuerySchema,
  getPurchasePaymentStatsQuerySchema,
} from './purchasePayment.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'PURCHASE_PAYMENT',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'LIST PURCHASE PAYMENTS',
    controller: 'purchasePaymentController.getAll',
    service: 'purchasePaymentService.getPurchasePayments',
    operation: 'List supplier purchase payments with allocated and unallocated amounts',
  }),
  verifyToken,
  validate(getPurchasePaymentsQuerySchema, 'query'),
  getAll
);

router.get(
  '/stats',
  setApiContext({
    module: 'PURCHASE_PAYMENT',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET PURCHASE PAYMENT STATS',
    controller: 'purchasePaymentController.getStats',
    service: 'purchasePaymentService.getPurchasePaymentStats',
    operation: 'Fetch purchase payment aggregate statistics',
  }),
  verifyToken,
  validate(getPurchasePaymentStatsQuerySchema, 'query'),
  getStats
);

router.get(
  '/supplier/:supplierId',
  setApiContext({
    module: 'PURCHASE_PAYMENT',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET PAYMENTS BY SUPPLIER',
    controller: 'purchasePaymentController.getBySupplier',
    service: 'purchasePaymentService.getPurchasePaymentsBySupplier',
    operation: 'Fetch purchase payments recorded for a supplier',
  }),
  verifyToken,
  validate(supplierIdParamSchema, 'params'),
  getBySupplier
);

router.get(
  '/:id/allocations',
  setApiContext({
    module: 'PURCHASE_PAYMENT',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET PAYMENT ALLOCATIONS',
    controller: 'purchasePaymentController.getAllocations',
    service: 'purchasePaymentService.getPurchasePaymentAllocations',
    operation: 'List invoice allocations linked to a purchase payment',
  }),
  verifyToken,
  validate(purchasePaymentIdParamSchema, 'params'),
  getAllocations
);

router.get(
  '/:id',
  setApiContext({
    module: 'PURCHASE_PAYMENT',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET PURCHASE PAYMENT BY ID',
    controller: 'purchasePaymentController.getById',
    service: 'purchasePaymentService.getPurchasePaymentById',
    operation: 'Fetch purchase payment with linked allocations',
  }),
  verifyToken,
  validate(purchasePaymentIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'PURCHASE_PAYMENT',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'CREATE PURCHASE PAYMENT',
    controller: 'purchasePaymentController.create',
    service: 'purchasePaymentService.createPurchasePayment',
    operation: 'Create draft or posted payment, update supplier ledger & optionally allocate invoices',
  }),
  verifyToken,
  validate(createPurchasePaymentSchema, 'body'),
  create
);

router.post(
  '/:id/post',
  setApiContext({
    module: 'PURCHASE_PAYMENT',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'POST PURCHASE PAYMENT',
    controller: 'purchasePaymentController.post',
    service: 'purchasePaymentService.postPurchasePayment',
    operation: 'Post draft payment to supplier ledger and optionally allocate invoices',
  }),
  verifyToken,
  validate(purchasePaymentIdParamSchema, 'params'),
  validate(postPurchasePaymentSchema, 'body'),
  post
);

router.post(
  '/:id/cancel',
  setApiContext({
    module: 'PURCHASE_PAYMENT',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'CANCEL PURCHASE PAYMENT',
    controller: 'purchasePaymentController.cancel',
    service: 'purchasePaymentService.cancelPurchasePayment',
    operation: 'Cancel payment, release allocations, and post offsetting supplier ledger entry',
  }),
  verifyToken,
  validate(purchasePaymentIdParamSchema, 'params'),
  cancel
);

router.delete(
  '/:id',
  setApiContext({
    module: 'PURCHASE_PAYMENT',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'DELETE PURCHASE PAYMENT',
    controller: 'purchasePaymentController.remove',
    service: 'purchasePaymentService.deletePurchasePayment',
    operation: 'Delete draft purchase payment',
  }),
  verifyToken,
  validate(purchasePaymentIdParamSchema, 'params'),
  remove
);

export default router;
