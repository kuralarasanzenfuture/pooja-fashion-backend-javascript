import { Router } from 'express';
import {
  getAll,
  getVariantCard,
  getById,
  create,
} from './stockMovement.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { variantIdParamSchema } from '../shared/stockManagement.validation.js';
import {
  stockMovementIdParamSchema,
  createStockMovementSchema,
  getStockMovementsQuerySchema,
  getVariantStockCardQuerySchema,
} from './stockMovement.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'STOCK_MOVEMENT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'LIST STOCK MOVEMENTS',
    controller: 'stockMovementController.getAll',
    service: 'stockMovementService.getStockMovements',
    operation: 'List immutable stock movement ledger entries with filters and pagination',
  }),
  verifyToken,
  validate(getStockMovementsQuerySchema, 'query'),
  getAll
);

router.get(
  '/variant/:variantId',
  setApiContext({
    module: 'STOCK_MOVEMENT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'GET VARIANT STOCK CARD',
    controller: 'stockMovementController.getVariantCard',
    service: 'stockMovementService.getVariantStockCard',
    operation: 'Generate chronological stock card ledger for a product variant',
  }),
  verifyToken,
  validate(variantIdParamSchema, 'params'),
  validate(getVariantStockCardQuerySchema, 'query'),
  getVariantCard
);

router.get(
  '/:id',
  setApiContext({
    module: 'STOCK_MOVEMENT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'GET STOCK MOVEMENT BY ID',
    controller: 'stockMovementController.getById',
    service: 'stockMovementService.getStockMovementById',
    operation: 'Fetch single stock movement entry by ID',
  }),
  verifyToken,
  validate(stockMovementIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'STOCK_MOVEMENT',
    category: 'STOCK MANAGEMENT',
    subcategory: 'POST STOCK MOVEMENT',
    controller: 'stockMovementController.create',
    service: 'stockMovementService.createStockMovement',
    operation: 'Post immutable opening or manual stock movement and update balance atomically',
  }),
  verifyToken,
  validate(createStockMovementSchema, 'body'),
  create
);

export default router;
