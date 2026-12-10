import { Router } from 'express';
import {
  getAll,
  getById,
  create,
  release,
  convert,
  expire,
  cancel,
} from './stockReservation.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  stockReservationIdParamSchema,
  createStockReservationSchema,
  convertStockReservationSchema,
  getStockReservationsQuerySchema,
} from './stockReservation.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'STOCK_RESERVATION',
    category: 'STOCK MANAGEMENT',
    subcategory: 'LIST STOCK RESERVATIONS',
    controller: 'stockReservationController.getAll',
    service: 'stockReservationService.getStockReservations',
    operation: 'List active and historical stock reservations',
  }),
  verifyToken,
  validate(getStockReservationsQuerySchema, 'query'),
  getAll
);

router.get(
  '/:id',
  setApiContext({
    module: 'STOCK_RESERVATION',
    category: 'STOCK MANAGEMENT',
    subcategory: 'GET STOCK RESERVATION BY ID',
    controller: 'stockReservationController.getById',
    service: 'stockReservationService.getStockReservationById',
    operation: 'Fetch single stock reservation by ID',
  }),
  verifyToken,
  validate(stockReservationIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'STOCK_RESERVATION',
    category: 'STOCK MANAGEMENT',
    subcategory: 'CREATE STOCK RESERVATION',
    controller: 'stockReservationController.create',
    service: 'stockReservationService.createStockReservation',
    operation: 'Reserve available inventory with atomic FOR UPDATE balance check',
  }),
  verifyToken,
  validate(createStockReservationSchema, 'body'),
  create
);

router.post(
  '/:id/release',
  setApiContext({
    module: 'STOCK_RESERVATION',
    category: 'STOCK MANAGEMENT',
    subcategory: 'RELEASE STOCK RESERVATION',
    controller: 'stockReservationController.release',
    service: 'stockReservationService.releaseStockReservation',
    operation: 'Release reserved stock back to available quantity',
  }),
  verifyToken,
  validate(stockReservationIdParamSchema, 'params'),
  release
);

router.post(
  '/:id/convert',
  setApiContext({
    module: 'STOCK_RESERVATION',
    category: 'STOCK MANAGEMENT',
    subcategory: 'CONVERT STOCK RESERVATION',
    controller: 'stockReservationController.convert',
    service: 'stockReservationService.convertStockReservation',
    operation: 'Convert reservation to sale deduction and release lock',
  }),
  verifyToken,
  validate(stockReservationIdParamSchema, 'params'),
  validate(convertStockReservationSchema, 'body'),
  convert
);

router.post(
  '/:id/expire',
  setApiContext({
    module: 'STOCK_RESERVATION',
    category: 'STOCK MANAGEMENT',
    subcategory: 'EXPIRE STOCK RESERVATION',
    controller: 'stockReservationController.expire',
    service: 'stockReservationService.expireStockReservation',
    operation: 'Mark active stock reservation as expired and release quantity',
  }),
  verifyToken,
  validate(stockReservationIdParamSchema, 'params'),
  expire
);

router.post(
  '/:id/cancel',
  setApiContext({
    module: 'STOCK_RESERVATION',
    category: 'STOCK MANAGEMENT',
    subcategory: 'CANCEL STOCK RESERVATION',
    controller: 'stockReservationController.cancel',
    service: 'stockReservationService.cancelStockReservation',
    operation: 'Cancel active stock reservation and release quantity',
  }),
  verifyToken,
  validate(stockReservationIdParamSchema, 'params'),
  cancel
);

export default router;
