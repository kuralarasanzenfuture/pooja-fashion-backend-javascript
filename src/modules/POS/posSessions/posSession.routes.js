import { Router } from 'express';
import {
  getAll,
  getOpen,
  getStats,
  getActiveByRegister,
  getById,
  getSummary,
  open,
  close,
  cancel,
} from './posSession.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  posSessionIdParamSchema,
  posSessionRegisterParamSchema,
  openPosSessionSchema,
  closePosSessionSchema,
  cancelPosSessionSchema,
  getPosSessionsQuerySchema,
} from './posSession.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'POS_SESSION',
    category: 'POS',
    subcategory: 'LIST POS SESSIONS',
    controller: 'posSessionController.getAll',
    service: 'posSessionService.getPosSessions',
    operation: 'List POS register cashier sessions',
  }),
  verifyToken,
  validate(getPosSessionsQuerySchema, 'query'),
  getAll
);

router.get(
  '/open',
  setApiContext({
    module: 'POS_SESSION',
    category: 'POS',
    subcategory: 'LIST OPEN POS SESSIONS',
    controller: 'posSessionController.getOpen',
    service: 'posSessionService.getOpenPosSessions',
    operation: 'List currently open POS register sessions',
  }),
  verifyToken,
  getOpen
);

router.get(
  '/stats',
  setApiContext({
    module: 'POS_SESSION',
    category: 'POS',
    subcategory: 'GET POS SESSION STATS',
    controller: 'posSessionController.getStats',
    service: 'posSessionService.getPosSessionStats',
    operation: 'Fetch POS session statistics',
  }),
  verifyToken,
  getStats
);

router.get(
  '/register/:registerId/active',
  setApiContext({
    module: 'POS_SESSION',
    category: 'POS',
    subcategory: 'GET ACTIVE SESSION BY REGISTER',
    controller: 'posSessionController.getActiveByRegister',
    service: 'posSessionService.getActiveSessionForRegister',
    operation: 'Fetch active open session for a POS register',
  }),
  verifyToken,
  validate(posSessionRegisterParamSchema, 'params'),
  getActiveByRegister
);

router.get(
  '/:id/summary',
  setApiContext({
    module: 'POS_SESSION',
    category: 'POS',
    subcategory: 'GET POS SESSION SUMMARY',
    controller: 'posSessionController.getSummary',
    service: 'posSessionService.getPosSessionSummary',
    operation: 'Calculate tender breakdown and expected drawer cash for session',
  }),
  verifyToken,
  validate(posSessionIdParamSchema, 'params'),
  getSummary
);

router.get(
  '/:id',
  setApiContext({
    module: 'POS_SESSION',
    category: 'POS',
    subcategory: 'GET POS SESSION',
    controller: 'posSessionController.getById',
    service: 'posSessionService.getPosSessionById',
    operation: 'Fetch POS session details by ID',
  }),
  verifyToken,
  validate(posSessionIdParamSchema, 'params'),
  getById
);

router.post(
  '/open',
  setApiContext({
    module: 'POS_SESSION',
    category: 'POS',
    subcategory: 'OPEN POS SESSION',
    controller: 'posSessionController.open',
    service: 'posSessionService.openPosSession',
    operation: 'Open a new cashier shift session on a POS register',
  }),
  verifyToken,
  validate(openPosSessionSchema),
  open
);

router.post(
  '/',
  setApiContext({
    module: 'POS_SESSION',
    category: 'POS',
    subcategory: 'OPEN POS SESSION',
    controller: 'posSessionController.open',
    service: 'posSessionService.openPosSession',
    operation: 'Open a new cashier shift session on a POS register',
  }),
  verifyToken,
  validate(openPosSessionSchema),
  open
);

router.post(
  '/:id/close',
  setApiContext({
    module: 'POS_SESSION',
    category: 'POS',
    subcategory: 'CLOSE POS SESSION',
    controller: 'posSessionController.close',
    service: 'posSessionService.closePosSession',
    operation: 'Close cashier session and reconcile expected vs actual drawer cash',
  }),
  verifyToken,
  validate(posSessionIdParamSchema, 'params'),
  validate(closePosSessionSchema),
  close
);

router.post(
  '/:id/cancel',
  setApiContext({
    module: 'POS_SESSION',
    category: 'POS',
    subcategory: 'CANCEL POS SESSION',
    controller: 'posSessionController.cancel',
    service: 'posSessionService.cancelPosSession',
    operation: 'Cancel an unused open POS register session',
  }),
  verifyToken,
  validate(posSessionIdParamSchema, 'params'),
  validate(cancelPosSessionSchema),
  cancel
);

export default router;
