import { Router } from 'express';
import { get, upsert, reset } from './barcodeSetting.controller.js';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validation.middleware.js';
import { setApiContext } from '../../middlewares/apiLogger.middleware.js';
import {
  getBarcodeSettingsQuerySchema,
  upsertBarcodeSettingsSchema,
  resetBarcodeSettingsSchema,
} from './barcodeSetting.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({ module: 'BARCODE_SETTING', category: 'BARCODE & LABELS', subcategory: 'GET SETTINGS' }),
  verifyToken,
  validate(getBarcodeSettingsQuerySchema, 'query'),
  get
);

router.put(
  '/',
  setApiContext({ module: 'BARCODE_SETTING', category: 'BARCODE & LABELS', subcategory: 'SAVE SETTINGS' }),
  verifyToken,
  validate(upsertBarcodeSettingsSchema),
  upsert
);

router.post(
  '/reset',
  verifyToken,
  validate(resetBarcodeSettingsSchema),
  reset
);

export default router;
