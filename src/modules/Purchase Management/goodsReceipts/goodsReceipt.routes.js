import { Router } from 'express';
import {
  getAll,
  getByPoId,
  getById,
  create,
  update,
  post,
  cancel,
  remove,
} from './goodsReceipt.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { purchaseOrderIdParamSchema } from '../shared/purchaseManagement.validation.js';
import {
  goodsReceiptIdParamSchema,
  createGoodsReceiptSchema,
  updateGoodsReceiptSchema,
  getGoodsReceiptsQuerySchema,
} from './goodsReceipt.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'GOODS_RECEIPT',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'LIST GOODS RECEIPTS',
    controller: 'goodsReceiptController.getAll',
    service: 'goodsReceiptService.getGoodsReceipts',
    operation: 'List Goods Receipt Notes (GRNs) with filters and pagination',
  }),
  verifyToken,
  validate(getGoodsReceiptsQuerySchema, 'query'),
  getAll
);

router.get(
  '/po/:purchaseOrderId',
  setApiContext({
    module: 'GOODS_RECEIPT',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET GRNS BY PURCHASE ORDER',
    controller: 'goodsReceiptController.getByPoId',
    service: 'goodsReceiptService.getGoodsReceiptsByPoId',
    operation: 'Fetch all goods receipts recorded against a purchase order',
  }),
  verifyToken,
  validate(purchaseOrderIdParamSchema, 'params'),
  getByPoId
);

router.get(
  '/:id',
  setApiContext({
    module: 'GOODS_RECEIPT',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET GRN BY ID',
    controller: 'goodsReceiptController.getById',
    service: 'goodsReceiptService.getGoodsReceiptById',
    operation: 'Fetch GRN with received, accepted, and rejected item quantities',
  }),
  verifyToken,
  validate(goodsReceiptIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'GOODS_RECEIPT',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'CREATE GOODS RECEIPT',
    controller: 'goodsReceiptController.create',
    service: 'goodsReceiptService.createGoodsReceipt',
    operation: 'Create draft or immediately posted Goods Receipt Note',
  }),
  verifyToken,
  validate(createGoodsReceiptSchema, 'body'),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'GOODS_RECEIPT',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'UPDATE GOODS RECEIPT',
    controller: 'goodsReceiptController.update',
    service: 'goodsReceiptService.updateGoodsReceipt',
    operation: 'Update draft Goods Receipt Note',
  }),
  verifyToken,
  validate(goodsReceiptIdParamSchema, 'params'),
  validate(updateGoodsReceiptSchema, 'body'),
  update
);

router.post(
  '/:id/post',
  setApiContext({
    module: 'GOODS_RECEIPT',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'POST GOODS RECEIPT TO STOCK',
    controller: 'goodsReceiptController.post',
    service: 'goodsReceiptService.postGoodsReceipt',
    operation: 'Post accepted GRN stock into stock_balances, stock_movements & update PO receipt progress',
  }),
  verifyToken,
  validate(goodsReceiptIdParamSchema, 'params'),
  post
);

router.post(
  '/:id/cancel',
  setApiContext({
    module: 'GOODS_RECEIPT',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'CANCEL GOODS RECEIPT',
    controller: 'goodsReceiptController.cancel',
    service: 'goodsReceiptService.cancelGoodsReceipt',
    operation: 'Cancel draft Goods Receipt Note',
  }),
  verifyToken,
  validate(goodsReceiptIdParamSchema, 'params'),
  cancel
);

router.delete(
  '/:id',
  setApiContext({
    module: 'GOODS_RECEIPT',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'DELETE GOODS RECEIPT',
    controller: 'goodsReceiptController.remove',
    service: 'goodsReceiptService.deleteGoodsReceipt',
    operation: 'Delete unlinked draft Goods Receipt Note',
  }),
  verifyToken,
  validate(goodsReceiptIdParamSchema, 'params'),
  remove
);

export default router;
