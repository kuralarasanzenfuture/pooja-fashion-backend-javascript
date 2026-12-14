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
} from './labelTemplate.controller.js';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validation.middleware.js';
import { setApiContext } from '../../middlewares/apiLogger.middleware.js';
import {
  labelTemplateIdParamSchema,
  createLabelTemplateSchema,
  updateLabelTemplateSchema,
  labelTemplateStatusSchema,
  seedLabelTemplatesSchema,
  getLabelTemplatesQuerySchema,
} from './labelTemplate.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({ module: 'LABEL_TEMPLATE', category: 'BARCODE & LABELS', subcategory: 'LIST' }),
  verifyToken,
  validate(getLabelTemplatesQuerySchema, 'query'),
  getAll
);

router.post(
  '/seed-defaults',
  setApiContext({ module: 'LABEL_TEMPLATE', category: 'BARCODE & LABELS', subcategory: 'SEED' }),
  verifyToken,
  validate(seedLabelTemplatesSchema),
  seedDefaults
);

router.get(
  '/:id',
  setApiContext({ module: 'LABEL_TEMPLATE', category: 'BARCODE & LABELS', subcategory: 'GET' }),
  verifyToken,
  validate(labelTemplateIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({ module: 'LABEL_TEMPLATE', category: 'BARCODE & LABELS', subcategory: 'CREATE' }),
  verifyToken,
  validate(createLabelTemplateSchema),
  create
);

router.put(
  '/:id',
  setApiContext({ module: 'LABEL_TEMPLATE', category: 'BARCODE & LABELS', subcategory: 'UPDATE' }),
  verifyToken,
  validate(labelTemplateIdParamSchema, 'params'),
  validate(updateLabelTemplateSchema),
  update
);

router.post(
  '/:id/set-default',
  verifyToken,
  validate(labelTemplateIdParamSchema, 'params'),
  setDefault
);

router.patch(
  '/:id/status',
  verifyToken,
  validate(labelTemplateIdParamSchema, 'params'),
  validate(labelTemplateStatusSchema),
  updateStatus
);

router.delete(
  '/:id',
  verifyToken,
  validate(labelTemplateIdParamSchema, 'params'),
  remove
);

export default router;
