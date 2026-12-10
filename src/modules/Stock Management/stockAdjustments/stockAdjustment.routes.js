import { Router } from 'express';
import {
  getAll,
  getById,
  create,
  update,
  post,
  cancel,
  remove,
} from './stockAdjustment.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  stockAdjustmentIdParamSchema,
  createStockAdjustmentSchema,
  updateStockAdjustmentSchema,
  getStockAdjustmentsQuerySchema,
} from './stockAdjustment.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'STOCK_ADJUSTMENT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'LIST STOCK ADJUSTMENTS',
    controller: 'stockAdjustmentController.getAll',
    service: 'stockAdjustmentService.getStockAdjustments',
    operation: 'List stock adjustments with filters and pagination',
  }),
  verifyToken,
  validate(getStockAdjustmentsQuerySchema, 'query'),
  getAll
);

router.get(
  '/:id',
  setApiContext({
    module: 'STOCK_ADJUSTMENT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'GET STOCK ADJUSTMENT BY ID',
    controller: 'stockAdjustmentController.getById',
    service: 'stockAdjustmentService.getStockAdjustmentById',
    operation: 'Fetch stock adjustment with items',
  }),
  verifyToken,
  validate(stockAdjustmentIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'STOCK_ADJUSTMENT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'CREATE STOCK ADJUSTMENT',
    controller: 'stockAdjustmentController.create',
    service: 'stockAdjustmentService.createStockAdjustment',
    operation: 'Create stock adjustment (draft or immediate post)',
  }),
  verifyToken,
  validate(createStockAdjustmentSchema, 'body'),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'STOCK_ADJUSTMENT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'UPDATE STOCK ADJUSTMENT',
    controller: 'stockAdjustmentController.update',
    service: 'stockAdjustmentService.updateStockAdjustment',
    operation: 'Update draft stock adjustment',
  }),
  verifyToken,
  validate(stockAdjustmentIdParamSchema, 'params'),
  validate(updateStockAdjustmentSchema, 'body'),
  update
);

router.post(
  '/:id/post',
  setApiContext({
    module: 'STOCK_ADJUSTMENT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'POST STOCK ADJUSTMENT',
    controller: 'stockAdjustmentController.post',
    service: 'stockAdjustmentService.postStockAdjustment',
    operation: 'Post stock adjustment into movement ledger and balances',
  }),
  verifyToken,
  validate(stockAdjustmentIdParamSchema, 'params'),
  post
);

router.post(
  '/:id/cancel',
  setApiContext({
    module: 'STOCK_ADJUSTMENT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'CANCEL STOCK ADJUSTMENT',
    controller: 'stockAdjustmentController.cancel',
    service: 'stockAdjustmentService.cancelStockAdjustment',
    operation: 'Cancel draft stock adjustment',
  }),
  verifyToken,
  validate(stockAdjustmentIdParamSchema, 'params'),
  cancel
);

router.delete(
  '/:id',
  setApiContext({
    module: 'STOCK_ADJUSTMENT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'DELETE STOCK ADJUSTMENT',
    controller: 'stockAdjustmentController.remove',
    service: 'stockAdjustmentService.deleteStockAdjustment',
    operation: 'Delete draft stock adjustment',
  }),
  verifyToken,
  validate(stockAdjustmentIdParamSchema, 'params'),
  remove
);

export default router;
