import { Router } from 'express';
import {
  getAll,
  getStats,
  getById,
  create,
  reprint,
  updateStatus,
  remove,
} from './barcodePrintJob.controller.js';
import { verifyToken } from '../../middlewares/auth.middleware.js';
import { validate } from '../../middlewares/validation.middleware.js';
import { setApiContext } from '../../middlewares/apiLogger.middleware.js';
import {
  printJobIdParamSchema,
  createPrintJobSchema,
  updatePrintJobStatusSchema,
  getPrintJobsQuerySchema,
} from './barcodePrintJob.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({ module: 'BARCODE_PRINT_JOB', category: 'BARCODE & LABELS', subcategory: 'HISTORY' }),
  verifyToken,
  validate(getPrintJobsQuerySchema, 'query'),
  getAll
);

router.get('/stats', verifyToken, getStats);

router.get(
  '/:id',
  verifyToken,
  validate(printJobIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  verifyToken,
  validate(createPrintJobSchema),
  create
);

router.post(
  '/:id/reprint',
  verifyToken,
  validate(printJobIdParamSchema, 'params'),
  reprint
);

router.patch(
  '/:id/status',
  verifyToken,
  validate(printJobIdParamSchema, 'params'),
  validate(updatePrintJobStatusSchema),
  updateStatus
);

router.delete(
  '/:id',
  verifyToken,
  validate(printJobIdParamSchema, 'params'),
  remove
);

export default router;
