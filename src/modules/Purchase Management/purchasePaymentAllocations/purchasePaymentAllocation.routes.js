import { Router } from 'express';
import {
  getAll,
  getByPayment,
  getByInvoice,
  getById,
  create,
  bulkCreate,
  remove,
} from './purchasePaymentAllocation.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  purchasePaymentIdParamSchema,
  purchaseInvoiceIdParamSchema,
} from '../shared/purchaseManagement.validation.js';
import {
  purchasePaymentAllocationIdParamSchema,
  createPurchasePaymentAllocationSchema,
  bulkAllocatePurchasePaymentSchema,
  getPurchasePaymentAllocationsQuerySchema,
} from './purchasePaymentAllocation.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'PURCHASE_PAYMENT_ALLOCATION',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'LIST PURCHASE PAYMENT ALLOCATIONS',
    controller: 'purchasePaymentAllocationController.getAll',
    service: 'purchasePaymentAllocationService.getAllocations',
    operation: 'List supplier payment-to-invoice allocations',
  }),
  verifyToken,
  validate(getPurchasePaymentAllocationsQuerySchema, 'query'),
  getAll
);

router.get(
  '/payment/:paymentId',
  setApiContext({
    module: 'PURCHASE_PAYMENT_ALLOCATION',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET ALLOCATIONS BY PAYMENT',
    controller: 'purchasePaymentAllocationController.getByPayment',
    service: 'purchasePaymentAllocationService.getAllocationsByPayment',
    operation: 'Fetch invoice allocations linked to a purchase payment',
  }),
  verifyToken,
  validate(purchasePaymentIdParamSchema, 'params'),
  getByPayment
);

router.get(
  '/invoice/:invoiceId',
  setApiContext({
    module: 'PURCHASE_PAYMENT_ALLOCATION',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET ALLOCATIONS BY INVOICE',
    controller: 'purchasePaymentAllocationController.getByInvoice',
    service: 'purchasePaymentAllocationService.getAllocationsByInvoice',
    operation: 'Fetch payment allocations applied to a purchase invoice',
  }),
  verifyToken,
  validate(purchaseInvoiceIdParamSchema, 'params'),
  getByInvoice
);

router.get(
  '/:id',
  setApiContext({
    module: 'PURCHASE_PAYMENT_ALLOCATION',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET ALLOCATION BY ID',
    controller: 'purchasePaymentAllocationController.getById',
    service: 'purchasePaymentAllocationService.getAllocationById',
    operation: 'Fetch single payment allocation record',
  }),
  verifyToken,
  validate(purchasePaymentAllocationIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'PURCHASE_PAYMENT_ALLOCATION',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'ALLOCATE PAYMENT TO INVOICE',
    controller: 'purchasePaymentAllocationController.create',
    service: 'purchasePaymentAllocationService.createAllocation',
    operation: 'Allocate posted purchase payment to invoice with FOR UPDATE row locks',
  }),
  verifyToken,
  validate(createPurchasePaymentAllocationSchema, 'body'),
  create
);

router.post(
  '/bulk',
  setApiContext({
    module: 'PURCHASE_PAYMENT_ALLOCATION',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'BULK ALLOCATE PAYMENT',
    controller: 'purchasePaymentAllocationController.bulkCreate',
    service: 'purchasePaymentAllocationService.bulkAllocate',
    operation: 'Allocate one posted payment across multiple supplier invoices atomically',
  }),
  verifyToken,
  validate(bulkAllocatePurchasePaymentSchema, 'body'),
  bulkCreate
);

router.delete(
  '/:id',
  setApiContext({
    module: 'PURCHASE_PAYMENT_ALLOCATION',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'RELEASE PAYMENT ALLOCATION',
    controller: 'purchasePaymentAllocationController.remove',
    service: 'purchasePaymentAllocationService.deleteAllocation',
    operation: 'Release payment allocation and recalculate purchase invoice status',
  }),
  verifyToken,
  validate(purchasePaymentAllocationIdParamSchema, 'params'),
  remove
);

export default router;
