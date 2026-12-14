import { Router } from 'express';
import {
  getAll,
  getStats,
  getById,
  create,
  post,
  cancel,
} from './salesExchange.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  salesExchangeIdParamSchema,
  getSalesExchangesQuerySchema,
  createSalesExchangeSchema,
  postSalesExchangeSchema,
} from './salesExchange.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'SALES_EXCHANGE',
    category: 'POS EXCHANGES',
    subcategory: 'LIST SALES EXCHANGES',
    controller: 'salesExchangeController.getAll',
    service: 'salesExchangeService.getSalesExchanges',
    operation: 'List product exchanges and price difference settlements',
  }),
  verifyToken,
  validate(getSalesExchangesQuerySchema, 'query'),
  getAll
);

router.get(
  '/stats',
  setApiContext({
    module: 'SALES_EXCHANGE',
    category: 'POS EXCHANGES',
    subcategory: 'GET SALES EXCHANGE STATS',
    controller: 'salesExchangeController.getStats',
    service: 'salesExchangeService.getSalesExchangeStats',
    operation: 'Fetch sales exchange statistics and net differences',
  }),
  verifyToken,
  getStats
);

router.get(
  '/:id',
  setApiContext({
    module: 'SALES_EXCHANGE',
    category: 'POS EXCHANGES',
    subcategory: 'GET SALES EXCHANGE',
    controller: 'salesExchangeController.getById',
    service: 'salesExchangeService.getSalesExchangeById',
    operation: 'Fetch sales exchange details with paired return and replacement items',
  }),
  verifyToken,
  validate(salesExchangeIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'SALES_EXCHANGE',
    category: 'POS EXCHANGES',
    subcategory: 'CREATE SALES EXCHANGE',
    controller: 'salesExchangeController.create',
    service: 'salesExchangeService.createSalesExchange',
    operation: 'Create and settle an exchange between returned goods and replacement sale',
  }),
  verifyToken,
  validate(createSalesExchangeSchema),
  create
);

router.post(
  '/:id/post',
  setApiContext({
    module: 'SALES_EXCHANGE',
    category: 'POS EXCHANGES',
    subcategory: 'POST SALES EXCHANGE',
    controller: 'salesExchangeController.post',
    service: 'salesExchangeService.postSalesExchange',
    operation: 'Post a draft exchange and settle stock, difference payment/refund & ledger',
  }),
  verifyToken,
  validate(salesExchangeIdParamSchema, 'params'),
  validate(postSalesExchangeSchema),
  post
);

router.post(
  '/:id/cancel',
  setApiContext({
    module: 'SALES_EXCHANGE',
    category: 'POS EXCHANGES',
    subcategory: 'CANCEL DRAFT SALES EXCHANGE',
    controller: 'salesExchangeController.cancel',
    service: 'salesExchangeService.cancelSalesExchange',
    operation: 'Cancel a draft sales exchange',
  }),
  verifyToken,
  validate(salesExchangeIdParamSchema, 'params'),
  cancel
);

export default router;
