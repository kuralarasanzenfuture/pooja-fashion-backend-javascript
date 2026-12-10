import { Router } from 'express';
import {
  getAll,
  getById,
  create,
  update,
  ship,
  receive,
  cancel,
  remove,
} from './stockTransfer.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  stockTransferIdParamSchema,
  createStockTransferSchema,
  updateStockTransferSchema,
  receiveStockTransferSchema,
  getStockTransfersQuerySchema,
} from './stockTransfer.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'STOCK_TRANSFER',
    category: 'STOCK MANAGEMENT',
    subcategory: 'LIST STOCK TRANSFERS',
    controller: 'stockTransferController.getAll',
    service: 'stockTransferService.getStockTransfers',
    operation: 'List inter-location stock transfers with filters and pagination',
  }),
  verifyToken,
  validate(getStockTransfersQuerySchema, 'query'),
  getAll
);

router.get(
  '/:id',
  setApiContext({
    module: 'STOCK_TRANSFER',
    category: 'STOCK MANAGEMENT',
    subcategory: 'GET STOCK TRANSFER BY ID',
    controller: 'stockTransferController.getById',
    service: 'stockTransferService.getStockTransferById',
    operation: 'Fetch stock transfer with line items',
  }),
  verifyToken,
  validate(stockTransferIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'STOCK_TRANSFER',
    category: 'STOCK MANAGEMENT',
    subcategory: 'CREATE STOCK TRANSFER',
    controller: 'stockTransferController.create',
    service: 'stockTransferService.createStockTransfer',
    operation: 'Create draft stock transfer with items',
  }),
  verifyToken,
  validate(createStockTransferSchema, 'body'),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'STOCK_TRANSFER',
    category: 'STOCK MANAGEMENT',
    subcategory: 'UPDATE STOCK TRANSFER',
    controller: 'stockTransferController.update',
    service: 'stockTransferService.updateStockTransfer',
    operation: 'Update draft stock transfer header or items',
  }),
  verifyToken,
  validate(stockTransferIdParamSchema, 'params'),
  validate(updateStockTransferSchema, 'body'),
  update
);

router.post(
  '/:id/ship',
  setApiContext({
    module: 'STOCK_TRANSFER',
    category: 'STOCK MANAGEMENT',
    subcategory: 'SHIP STOCK TRANSFER',
    controller: 'stockTransferController.ship',
    service: 'stockTransferService.shipStockTransfer',
    operation: 'Ship transfer and deduct stock from source location',
  }),
  verifyToken,
  validate(stockTransferIdParamSchema, 'params'),
  ship
);

router.post(
  '/:id/receive',
  setApiContext({
    module: 'STOCK_TRANSFER',
    category: 'STOCK MANAGEMENT',
    subcategory: 'RECEIVE STOCK TRANSFER',
    controller: 'stockTransferController.receive',
    service: 'stockTransferService.receiveStockTransfer',
    operation: 'Receive full or partial transfer items at destination location',
  }),
  verifyToken,
  validate(stockTransferIdParamSchema, 'params'),
  validate(receiveStockTransferSchema, 'body'),
  receive
);

router.post(
  '/:id/cancel',
  setApiContext({
    module: 'STOCK_TRANSFER',
    category: 'STOCK MANAGEMENT',
    subcategory: 'CANCEL STOCK TRANSFER',
    controller: 'stockTransferController.cancel',
    service: 'stockTransferService.cancelStockTransfer',
    operation: 'Cancel draft stock transfer',
  }),
  verifyToken,
  validate(stockTransferIdParamSchema, 'params'),
  cancel
);

router.delete(
  '/:id',
  setApiContext({
    module: 'STOCK_TRANSFER',
    category: 'STOCK MANAGEMENT',
    subcategory: 'DELETE STOCK TRANSFER',
    controller: 'stockTransferController.remove',
    service: 'stockTransferService.deleteStockTransfer',
    operation: 'Delete draft stock transfer',
  }),
  verifyToken,
  validate(stockTransferIdParamSchema, 'params'),
  remove
);

export default router;
