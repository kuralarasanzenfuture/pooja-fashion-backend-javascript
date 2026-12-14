import { Router } from 'express';
import {
  getAll,
  getAllUnpaginated,
  getStats,
  getById,
  create,
  update,
  updateStatus,
  setDefault,
  remove,
} from './posRegister.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  posRegisterIdParamSchema,
  createPosRegisterSchema,
  updatePosRegisterSchema,
  updatePosRegisterStatusSchema,
  getPosRegistersQuerySchema,
} from './posRegister.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'POS_REGISTER',
    category: 'POS',
    subcategory: 'LIST POS REGISTERS',
    controller: 'posRegisterController.getAll',
    service: 'posRegisterService.getPosRegisters',
    operation: 'List POS billing counters / registers',
  }),
  verifyToken,
  validate(getPosRegistersQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'POS_REGISTER',
    category: 'POS',
    subcategory: 'GET ALL POS REGISTERS',
    controller: 'posRegisterController.getAllUnpaginated',
    service: 'posRegisterService.getAllPosRegisters',
    operation: 'Fetch all POS registers without pagination',
  }),
  verifyToken,
  validate(getPosRegistersQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/stats',
  setApiContext({
    module: 'POS_REGISTER',
    category: 'POS',
    subcategory: 'GET POS REGISTER STATS',
    controller: 'posRegisterController.getStats',
    service: 'posRegisterService.getPosRegisterStats',
    operation: 'Fetch POS register and active session counts',
  }),
  verifyToken,
  getStats
);

router.get(
  '/:id',
  setApiContext({
    module: 'POS_REGISTER',
    category: 'POS',
    subcategory: 'GET POS REGISTER',
    controller: 'posRegisterController.getById',
    service: 'posRegisterService.getPosRegisterById',
    operation: 'Fetch POS register details by ID',
  }),
  verifyToken,
  validate(posRegisterIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'POS_REGISTER',
    category: 'POS',
    subcategory: 'CREATE POS REGISTER',
    controller: 'posRegisterController.create',
    service: 'posRegisterService.createPosRegister',
    operation: 'Create a POS billing terminal/counter',
  }),
  verifyToken,
  validate(createPosRegisterSchema),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'POS_REGISTER',
    category: 'POS',
    subcategory: 'UPDATE POS REGISTER',
    controller: 'posRegisterController.update',
    service: 'posRegisterService.updatePosRegister',
    operation: 'Update POS register details',
  }),
  verifyToken,
  validate(posRegisterIdParamSchema, 'params'),
  validate(updatePosRegisterSchema),
  update
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'POS_REGISTER',
    category: 'POS',
    subcategory: 'UPDATE POS REGISTER STATUS',
    controller: 'posRegisterController.updateStatus',
    service: 'posRegisterService.updatePosRegisterStatus',
    operation: 'Activate or deactivate a POS register',
  }),
  verifyToken,
  validate(posRegisterIdParamSchema, 'params'),
  validate(updatePosRegisterStatusSchema),
  updateStatus
);

router.patch(
  '/:id/default',
  setApiContext({
    module: 'POS_REGISTER',
    category: 'POS',
    subcategory: 'SET DEFAULT POS REGISTER',
    controller: 'posRegisterController.setDefault',
    service: 'posRegisterService.setDefaultPosRegister',
    operation: 'Mark POS register as branch default',
  }),
  verifyToken,
  validate(posRegisterIdParamSchema, 'params'),
  setDefault
);

router.delete(
  '/:id',
  setApiContext({
    module: 'POS_REGISTER',
    category: 'POS',
    subcategory: 'DELETE POS REGISTER',
    controller: 'posRegisterController.remove',
    service: 'posRegisterService.deletePosRegister',
    operation: 'Delete unreferenced POS register',
  }),
  verifyToken,
  validate(posRegisterIdParamSchema, 'params'),
  remove
);

export default router;
