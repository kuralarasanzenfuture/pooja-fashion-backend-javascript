import { Router } from 'express';
import {
  getAll,
  getBySaleId,
  getStats,
  getById,
  create,
  update,
  post,
  addRefunds,
  cancel,
} from './salesReturn.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  salesReturnIdParamSchema,
  salesReturnSaleParamSchema,
  getSalesReturnsQuerySchema,
  createSalesReturnSchema,
  updateSalesReturnSchema,
  postSalesReturnSchema,
  addSalesReturnRefundSchema,
} from './salesReturn.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'SALES_RETURN',
    category: 'POS RETURNS',
    subcategory: 'LIST SALES RETURNS',
    controller: 'salesReturnController.getAll',
    service: 'salesReturnService.getSalesReturns',
    operation: 'List sales returns across POS bills and invoices',
  }),
  verifyToken,
  validate(getSalesReturnsQuerySchema, 'query'),
  getAll
);

router.get(
  '/stats',
  setApiContext({
    module: 'SALES_RETURN',
    category: 'POS RETURNS',
    subcategory: 'GET SALES RETURN STATS',
    controller: 'salesReturnController.getStats',
    service: 'salesReturnService.getSalesReturnStats',
    operation: 'Fetch sales return statistics',
  }),
  verifyToken,
  getStats
);

router.get(
  '/sale/:saleId',
  setApiContext({
    module: 'SALES_RETURN',
    category: 'POS RETURNS',
    subcategory: 'GET RETURNS BY ORIGINAL SALE',
    controller: 'salesReturnController.getBySaleId',
    service: 'salesReturnService.getSalesReturnsBySaleId',
    operation: 'Fetch all sales returns linked to an original sale',
  }),
  verifyToken,
  validate(salesReturnSaleParamSchema, 'params'),
  getBySaleId
);

router.get(
  '/:id',
  setApiContext({
    module: 'SALES_RETURN',
    category: 'POS RETURNS',
    subcategory: 'GET SALES RETURN',
    controller: 'salesReturnController.getById',
    service: 'salesReturnService.getSalesReturnById',
    operation: 'Fetch sales return details with returned items and refunds',
  }),
  verifyToken,
  validate(salesReturnIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'SALES_RETURN',
    category: 'POS RETURNS',
    subcategory: 'CREATE SALES RETURN',
    controller: 'salesReturnController.create',
    service: 'salesReturnService.createSalesReturn',
    operation: 'Create a sales return with disposition, stock restock, refund/credit settlement',
  }),
  verifyToken,
  validate(createSalesReturnSchema),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'SALES_RETURN',
    category: 'POS RETURNS',
    subcategory: 'UPDATE DRAFT SALES RETURN',
    controller: 'salesReturnController.update',
    service: 'salesReturnService.updateSalesReturn',
    operation: 'Update a draft sales return before posting',
  }),
  verifyToken,
  validate(salesReturnIdParamSchema, 'params'),
  validate(updateSalesReturnSchema),
  update
);

router.post(
  '/:id/post',
  setApiContext({
    module: 'SALES_RETURN',
    category: 'POS RETURNS',
    subcategory: 'POST SALES RETURN',
    controller: 'salesReturnController.post',
    service: 'salesReturnService.postSalesReturn',
    operation: 'Post a draft sales return to update stock, sale status, refunds and ledger',
  }),
  verifyToken,
  validate(salesReturnIdParamSchema, 'params'),
  validate(postSalesReturnSchema),
  post
);

router.post(
  '/:id/refunds',
  setApiContext({
    module: 'SALES_RETURN',
    category: 'POS RETURNS',
    subcategory: 'RECORD RETURN REFUNDS',
    controller: 'salesReturnController.addRefunds',
    service: 'salesReturnService.addSalesReturnRefunds',
    operation: 'Record refund payout against a posted sales return',
  }),
  verifyToken,
  validate(salesReturnIdParamSchema, 'params'),
  validate(addSalesReturnRefundSchema),
  addRefunds
);

router.post(
  '/:id/cancel',
  setApiContext({
    module: 'SALES_RETURN',
    category: 'POS RETURNS',
    subcategory: 'CANCEL DRAFT SALES RETURN',
    controller: 'salesReturnController.cancel',
    service: 'salesReturnService.cancelSalesReturn',
    operation: 'Cancel an unposted draft sales return',
  }),
  verifyToken,
  validate(salesReturnIdParamSchema, 'params'),
  cancel
);

export default router;
