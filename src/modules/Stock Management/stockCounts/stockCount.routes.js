import { Router } from 'express';
import {
  getAll,
  getById,
  create,
  update,
  start,
  complete,
  post,
  cancel,
  remove,
} from './stockCount.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  stockCountIdParamSchema,
  createStockCountSchema,
  updateStockCountSchema,
  completeStockCountSchema,
  getStockCountsQuerySchema,
} from './stockCount.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'STOCK_COUNT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'LIST STOCK COUNTS',
    controller: 'stockCountController.getAll',
    service: 'stockCountService.getStockCounts',
    operation: 'List cycle count sheets with filters and pagination',
  }),
  verifyToken,
  validate(getStockCountsQuerySchema, 'query'),
  getAll
);

router.get(
  '/:id',
  setApiContext({
    module: 'STOCK_COUNT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'GET STOCK COUNT BY ID',
    controller: 'stockCountController.getById',
    service: 'stockCountService.getStockCountById',
    operation: 'Fetch stock count with system, counted, and variance quantities',
  }),
  verifyToken,
  validate(stockCountIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'STOCK_COUNT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'CREATE STOCK COUNT',
    controller: 'stockCountController.create',
    service: 'stockCountService.createStockCount',
    operation: 'Create stock count sheet and snapshot system quantities',
  }),
  verifyToken,
  validate(createStockCountSchema, 'body'),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'STOCK_COUNT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'UPDATE STOCK COUNT',
    controller: 'stockCountController.update',
    service: 'stockCountService.updateStockCount',
    operation: 'Update draft/in_progress stock count items',
  }),
  verifyToken,
  validate(stockCountIdParamSchema, 'params'),
  validate(updateStockCountSchema, 'body'),
  update
);

router.post(
  '/:id/start',
  setApiContext({
    module: 'STOCK_COUNT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'START STOCK COUNT',
    controller: 'stockCountController.start',
    service: 'stockCountService.startStockCount',
    operation: 'Transition stock count to in_progress',
  }),
  verifyToken,
  validate(stockCountIdParamSchema, 'params'),
  start
);

router.post(
  '/:id/complete',
  setApiContext({
    module: 'STOCK_COUNT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'COMPLETE STOCK COUNT',
    controller: 'stockCountController.complete',
    service: 'stockCountService.completeStockCount',
    operation: 'Record final counted quantities and mark stock count completed',
  }),
  verifyToken,
  validate(stockCountIdParamSchema, 'params'),
  validate(completeStockCountSchema, 'body'),
  complete
);

router.post(
  '/:id/post',
  setApiContext({
    module: 'STOCK_COUNT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'POST STOCK COUNT VARIANCES',
    controller: 'stockCountController.post',
    service: 'stockCountService.postStockCount',
    operation: 'Post stock count variances into movement ledger and balances',
  }),
  verifyToken,
  validate(stockCountIdParamSchema, 'params'),
  post
);

router.post(
  '/:id/cancel',
  setApiContext({
    module: 'STOCK_COUNT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'CANCEL STOCK COUNT',
    controller: 'stockCountController.cancel',
    service: 'stockCountService.cancelStockCount',
    operation: 'Cancel unposted stock count',
  }),
  verifyToken,
  validate(stockCountIdParamSchema, 'params'),
  cancel
);

router.delete(
  '/:id',
  setApiContext({
    module: 'STOCK_COUNT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'DELETE STOCK COUNT',
    controller: 'stockCountController.remove',
    service: 'stockCountService.deleteStockCount',
    operation: 'Delete draft stock count',
  }),
  verifyToken,
  validate(stockCountIdParamSchema, 'params'),
  remove
);

export default router;
