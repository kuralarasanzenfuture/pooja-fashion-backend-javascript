import { Router } from 'express';
import {
  getAll,
  getUnpaid,
  getBySupplier,
  getById,
  create,
  update,
  post,
  cancel,
  remove,
} from './purchaseInvoice.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { supplierIdParamSchema } from '../shared/purchaseManagement.validation.js';
import {
  purchaseInvoiceIdParamSchema,
  createPurchaseInvoiceSchema,
  updatePurchaseInvoiceSchema,
  getPurchaseInvoicesQuerySchema,
} from './purchaseInvoice.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'PURCHASE_INVOICE',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'LIST PURCHASE INVOICES',
    controller: 'purchaseInvoiceController.getAll',
    service: 'purchaseInvoiceService.getPurchaseInvoices',
    operation: 'List purchase invoices with GST breakdown and live balance_due',
  }),
  verifyToken,
  validate(getPurchaseInvoicesQuerySchema, 'query'),
  getAll
);

router.get(
  '/unpaid',
  setApiContext({
    module: 'PURCHASE_INVOICE',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'LIST UNPAID PURCHASE INVOICES',
    controller: 'purchaseInvoiceController.getUnpaid',
    service: 'purchaseInvoiceService.getUnpaidPurchaseInvoices',
    operation: 'Fetch unpaid and partially paid supplier purchase invoices',
  }),
  verifyToken,
  validate(getPurchaseInvoicesQuerySchema, 'query'),
  getUnpaid
);

router.get(
  '/supplier/:supplierId',
  setApiContext({
    module: 'PURCHASE_INVOICE',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET PURCHASE INVOICES BY SUPPLIER',
    controller: 'purchaseInvoiceController.getBySupplier',
    service: 'purchaseInvoiceService.getPurchaseInvoicesBySupplier',
    operation: 'Fetch purchase invoices belonging to a supplier',
  }),
  verifyToken,
  validate(supplierIdParamSchema, 'params'),
  getBySupplier
);

router.get(
  '/:id',
  setApiContext({
    module: 'PURCHASE_INVOICE',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET PURCHASE INVOICE BY ID',
    controller: 'purchaseInvoiceController.getById',
    service: 'purchaseInvoiceService.getPurchaseInvoiceById',
    operation: 'Fetch purchase invoice with GST line items and settlement status',
  }),
  verifyToken,
  validate(purchaseInvoiceIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'PURCHASE_INVOICE',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'CREATE PURCHASE INVOICE',
    controller: 'purchaseInvoiceController.create',
    service: 'purchaseInvoiceService.createPurchaseInvoice',
    operation: 'Create draft or immediately posted supplier purchase invoice',
  }),
  verifyToken,
  validate(createPurchaseInvoiceSchema, 'body'),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'PURCHASE_INVOICE',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'UPDATE PURCHASE INVOICE',
    controller: 'purchaseInvoiceController.update',
    service: 'purchaseInvoiceService.updatePurchaseInvoice',
    operation: 'Update draft purchase invoice and line items',
  }),
  verifyToken,
  validate(purchaseInvoiceIdParamSchema, 'params'),
  validate(updatePurchaseInvoiceSchema, 'body'),
  update
);

router.post(
  '/:id/post',
  setApiContext({
    module: 'PURCHASE_INVOICE',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'POST PURCHASE INVOICE',
    controller: 'purchaseInvoiceController.post',
    service: 'purchaseInvoiceService.postPurchaseInvoice',
    operation: 'Post purchase invoice to supplier Accounts Payable ledger',
  }),
  verifyToken,
  validate(purchaseInvoiceIdParamSchema, 'params'),
  post
);

router.post(
  '/:id/cancel',
  setApiContext({
    module: 'PURCHASE_INVOICE',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'CANCEL PURCHASE INVOICE',
    controller: 'purchaseInvoiceController.cancel',
    service: 'purchaseInvoiceService.cancelPurchaseInvoice',
    operation: 'Cancel purchase invoice and post reversal entry if posted',
  }),
  verifyToken,
  validate(purchaseInvoiceIdParamSchema, 'params'),
  cancel
);

router.delete(
  '/:id',
  setApiContext({
    module: 'PURCHASE_INVOICE',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'DELETE PURCHASE INVOICE',
    controller: 'purchaseInvoiceController.remove',
    service: 'purchaseInvoiceService.deletePurchaseInvoice',
    operation: 'Delete draft purchase invoice',
  }),
  verifyToken,
  validate(purchaseInvoiceIdParamSchema, 'params'),
  remove
);

export default router;
