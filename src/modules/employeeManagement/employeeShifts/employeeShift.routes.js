import { Router } from 'express';
import {
  getAll,
  getAllUnpaginated,
  getStats,
  getById,
  create,
  seedDefaults,
  update,
  updateStatus,
  remove,
} from './employeeShift.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  employeeShiftIdParamSchema,
  createShiftSchema,
  seedDefaultShiftsSchema,
  updateShiftSchema,
  updateShiftStatusSchema,
  getShiftsQuerySchema,
} from './employeeShift.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'EMPLOYEE_SHIFT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'LIST SHIFTS',
    controller: 'employeeShiftController.getAll',
    service: 'employeeShiftService.getShifts',
    operation: 'List employee work shifts with pagination and search',
  }),
  verifyToken,
  validate(getShiftsQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'EMPLOYEE_SHIFT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET ALL SHIFTS',
    controller: 'employeeShiftController.getAllUnpaginated',
    service: 'employeeShiftService.getAllShifts',
    operation: 'Fetch all employee shifts without pagination',
  }),
  verifyToken,
  validate(getShiftsQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/stats',
  setApiContext({
    module: 'EMPLOYEE_SHIFT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET SHIFT STATS',
    controller: 'employeeShiftController.getStats',
    service: 'employeeShiftService.getShiftStats',
    operation: 'Fetch active/inactive employee shift statistics',
  }),
  verifyToken,
  getStats
);

router.post(
  '/seed-defaults',
  setApiContext({
    module: 'EMPLOYEE_SHIFT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'SEED DEFAULT SHIFTS',
    controller: 'employeeShiftController.seedDefaults',
    service: 'employeeShiftService.seedDefaultShifts',
    operation: 'Seed MORNING, EVENING & GENERAL shifts',
  }),
  verifyToken,
  validate(seedDefaultShiftsSchema),
  seedDefaults
);

router.get(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_SHIFT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET SHIFT',
    controller: 'employeeShiftController.getById',
    service: 'employeeShiftService.getShiftById',
    operation: 'Fetch employee shift details by ID',
  }),
  verifyToken,
  validate(employeeShiftIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'EMPLOYEE_SHIFT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'CREATE SHIFT',
    controller: 'employeeShiftController.create',
    service: 'employeeShiftService.createShift',
    operation: 'Create a work shift master record',
  }),
  verifyToken,
  validate(createShiftSchema),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_SHIFT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPDATE SHIFT',
    controller: 'employeeShiftController.update',
    service: 'employeeShiftService.updateShift',
    operation: 'Update an employee shift',
  }),
  verifyToken,
  validate(employeeShiftIdParamSchema, 'params'),
  validate(updateShiftSchema),
  update
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'EMPLOYEE_SHIFT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPDATE SHIFT STATUS',
    controller: 'employeeShiftController.updateStatus',
    service: 'employeeShiftService.updateShiftStatus',
    operation: 'Activate or deactivate an employee shift',
  }),
  verifyToken,
  validate(employeeShiftIdParamSchema, 'params'),
  validate(updateShiftStatusSchema),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_SHIFT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'DELETE SHIFT',
    controller: 'employeeShiftController.remove',
    service: 'employeeShiftService.deleteShift',
    operation: 'Delete an unreferenced employee shift',
  }),
  verifyToken,
  validate(employeeShiftIdParamSchema, 'params'),
  remove
);

export default router;
