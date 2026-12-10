import { Router } from 'express';
import {
  getAll,
  getByInvoice,
  getById,
  create,
  update,
  post,
  cancel,
  remove,
} from './purchaseReturn.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { purchaseInvoiceIdParamSchema } from '../shared/purchaseManagement.validation.js';
import {
  purchaseReturnIdParamSchema,
  createPurchaseReturnSchema,
  updatePurchaseReturnSchema,
  postPurchaseReturnSchema,
  getPurchaseReturnsQuerySchema,
} from './purchaseReturn.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'PURCHASE_RETURN',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'LIST PURCHASE RETURNS',
    controller: 'purchaseReturnController.getAll',
    service: 'purchaseReturnService.getPurchaseReturns',
    operation: 'List supplier purchase returns with filters and pagination',
  }),
  verifyToken,
  validate(getPurchaseReturnsQuerySchema, 'query'),
  getAll
);

router.get(
  '/invoice/:invoiceId',
  setApiContext({
    module: 'PURCHASE_RETURN',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET RETURNS BY PURCHASE INVOICE',
    controller: 'purchaseReturnController.getByInvoice',
    service: 'purchaseReturnService.getPurchaseReturnsByInvoice',
    operation: 'Fetch purchase returns recorded against a purchase invoice',
  }),
  verifyToken,
  validate(purchaseInvoiceIdParamSchema, 'params'),
  getByInvoice
);

router.get(
  '/:id',
  setApiContext({
    module: 'PURCHASE_RETURN',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET PURCHASE RETURN BY ID',
    controller: 'purchaseReturnController.getById',
    service: 'purchaseReturnService.getPurchaseReturnById',
    operation: 'Fetch purchase return with returned items',
  }),
  verifyToken,
  validate(purchaseReturnIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'PURCHASE_RETURN',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'CREATE PURCHASE RETURN',
    controller: 'purchaseReturnController.create',
    service: 'purchaseReturnService.createPurchaseReturn',
    operation: 'Create draft or immediately posted supplier purchase return',
  }),
  verifyToken,
  validate(createPurchaseReturnSchema, 'body'),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'PURCHASE_RETURN',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'UPDATE PURCHASE RETURN',
    controller: 'purchaseReturnController.update',
    service: 'purchaseReturnService.updatePurchaseReturn',
    operation: 'Update draft purchase return',
  }),
  verifyToken,
  validate(purchaseReturnIdParamSchema, 'params'),
  validate(updatePurchaseReturnSchema, 'body'),
  update
);

router.post(
  '/:id/post',
  setApiContext({
    module: 'PURCHASE_RETURN',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'POST PURCHASE RETURN',
    controller: 'purchaseReturnController.post',
    service: 'purchaseReturnService.postPurchaseReturn',
    operation: 'Post purchase return to stock_movements and supplier ledger',
  }),
  verifyToken,
  validate(purchaseReturnIdParamSchema, 'params'),
  validate(postPurchaseReturnSchema, 'body'),
  post
);

router.post(
  '/:id/cancel',
  setApiContext({
    module: 'PURCHASE_RETURN',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'CANCEL PURCHASE RETURN',
    controller: 'purchaseReturnController.cancel',
    service: 'purchaseReturnService.cancelPurchaseReturn',
    operation: 'Cancel draft purchase return',
  }),
  verifyToken,
  validate(purchaseReturnIdParamSchema, 'params'),
  cancel
);

router.delete(
  '/:id',
  setApiContext({
    module: 'PURCHASE_RETURN',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'DELETE PURCHASE RETURN',
    controller: 'purchaseReturnController.remove',
    service: 'purchaseReturnService.deletePurchaseReturn',
    operation: 'Delete draft purchase return',
  }),
  verifyToken,
  validate(purchaseReturnIdParamSchema, 'params'),
  remove
);

export default router;
