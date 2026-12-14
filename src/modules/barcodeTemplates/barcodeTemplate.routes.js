import { Router } from 'express';
import {
  getAll,
  getById,
  create,
  update,
  setDefault,
  updateStatus,
  seedDefaults,
  remove,
} from './barcodeTemplate.controller.js';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validation.middleware.js';
import { setApiContext } from '../../middlewares/apiLogger.middleware.js';
import {
  barcodeTemplateIdParamSchema,
  createBarcodeTemplateSchema,
  updateBarcodeTemplateSchema,
  barcodeTemplateStatusSchema,
  seedBarcodeTemplatesSchema,
  getBarcodeTemplatesQuerySchema,
} from './barcodeTemplate.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({ module: 'BARCODE_TEMPLATE', category: 'BARCODE & LABELS', subcategory: 'LIST' }),
  verifyToken,
  validate(getBarcodeTemplatesQuerySchema, 'query'),
  getAll
);

router.post(
  '/seed-defaults',
  setApiContext({ module: 'BARCODE_TEMPLATE', category: 'BARCODE & LABELS', subcategory: 'SEED' }),
  verifyToken,
  validate(seedBarcodeTemplatesSchema),
  seedDefaults
);

router.get(
  '/:id',
  setApiContext({ module: 'BARCODE_TEMPLATE', category: 'BARCODE & LABELS', subcategory: 'GET' }),
  verifyToken,
  validate(barcodeTemplateIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({ module: 'BARCODE_TEMPLATE', category: 'BARCODE & LABELS', subcategory: 'CREATE' }),
  verifyToken,
  validate(createBarcodeTemplateSchema),
  create
);

router.put(
  '/:id',
  setApiContext({ module: 'BARCODE_TEMPLATE', category: 'BARCODE & LABELS', subcategory: 'UPDATE' }),
  verifyToken,
  validate(barcodeTemplateIdParamSchema, 'params'),
  validate(updateBarcodeTemplateSchema),
  update
);

router.post(
  '/:id/set-default',
  verifyToken,
  validate(barcodeTemplateIdParamSchema, 'params'),
  setDefault
);

router.patch(
  '/:id/status',
  verifyToken,
  validate(barcodeTemplateIdParamSchema, 'params'),
  validate(barcodeTemplateStatusSchema),
  updateStatus
);

router.delete(
  '/:id',
  verifyToken,
  validate(barcodeTemplateIdParamSchema, 'params'),
  remove
);

export default router;
