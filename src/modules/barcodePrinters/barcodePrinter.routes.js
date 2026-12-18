import { Router } from 'express';
import {
  getAll,
  getById,
  create,
  update,
  syncDiscovered,
  setDefault,
  updateStatus,
  remove,
} from './barcodePrinter.controller.js';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validation.middleware.js';
import { setApiContext } from '../../middlewares/apiLogger.middleware.js';
import {
  printerIdParamSchema,
  getPrintersQuerySchema,
  createPrinterSchema,
  updatePrinterSchema,
  syncDiscoveredPrintersSchema,
  updatePrinterStatusSchema,
} from './barcodePrinter.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({ module: 'BARCODE_PRINTER', category: 'BARCODE & LABELS', subcategory: 'PRINTERS' }),
  verifyToken,
  validate(getPrintersQuerySchema, 'query'),
  getAll
);

router.post(
  '/sync-discovered',
  setApiContext({ module: 'BARCODE_PRINTER', category: 'BARCODE & LABELS', subcategory: 'SYNC' }),
  verifyToken,
  validate(syncDiscoveredPrintersSchema),
  syncDiscovered
);

router.get(
  '/:id',
  verifyToken,
  validate(printerIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({ module: 'BARCODE_PRINTER', category: 'BARCODE & LABELS', subcategory: 'CREATE' }),
  verifyToken,
  validate(createPrinterSchema),
  create
);

router.put(
  '/:id',
  setApiContext({ module: 'BARCODE_PRINTER', category: 'BARCODE & LABELS', subcategory: 'UPDATE' }),
  verifyToken,
  validate(printerIdParamSchema, 'params'),
  validate(updatePrinterSchema),
  update
);

router.post(
  '/:id/set-default',
  verifyToken,
  validate(printerIdParamSchema, 'params'),
  setDefault
);

router.patch(
  '/:id/status',
  verifyToken,
  validate(printerIdParamSchema, 'params'),
  validate(updatePrinterStatusSchema),
  updateStatus
);

router.delete(
  '/:id',
  verifyToken,
  validate(printerIdParamSchema, 'params'),
  remove
);

export default router;
