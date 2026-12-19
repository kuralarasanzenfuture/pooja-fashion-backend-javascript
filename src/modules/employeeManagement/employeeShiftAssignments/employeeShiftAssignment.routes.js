import { Router } from 'express';
import {
  getAll,
  getAllUnpaginated,
  getStats,
  getByEmployee,
  getByShift,
  getById,
  create,
  update,
  updateStatus,
  remove,
} from './employeeShiftAssignment.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  employeeIdParamSchema,
  shiftParamSchema,
} from '../shared/employeeManagement.validation.js';
import {
  shiftAssignmentIdParamSchema,
  createShiftAssignmentSchema,
  updateShiftAssignmentSchema,
  updateShiftAssignmentStatusSchema,
  getShiftAssignmentsQuerySchema,
} from './employeeShiftAssignment.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'EMPLOYEE_SHIFT_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'LIST SHIFT ASSIGNMENTS',
    controller: 'employeeShiftAssignmentController.getAll',
    service: 'employeeShiftAssignmentService.getShiftAssignments',
    operation: 'List employee branch shift assignments with pagination',
  }),
  verifyToken,
  validate(getShiftAssignmentsQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'EMPLOYEE_SHIFT_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET ALL SHIFT ASSIGNMENTS',
    controller: 'employeeShiftAssignmentController.getAllUnpaginated',
    service: 'employeeShiftAssignmentService.getAllShiftAssignments',
    operation: 'Fetch all employee shift assignments without pagination',
  }),
  verifyToken,
  validate(getShiftAssignmentsQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/stats',
  setApiContext({
    module: 'EMPLOYEE_SHIFT_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET SHIFT ASSIGNMENT STATS',
    controller: 'employeeShiftAssignmentController.getStats',
    service: 'employeeShiftAssignmentService.getShiftAssignmentStats',
    operation: 'Fetch employee shift assignment counts',
  }),
  verifyToken,
  getStats
);

router.get(
  '/employee/:employeeId',
  setApiContext({
    module: 'EMPLOYEE_SHIFT_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET SHIFT ASSIGNMENTS BY EMPLOYEE',
    controller: 'employeeShiftAssignmentController.getByEmployee',
    service: 'employeeShiftAssignmentService.getShiftAssignmentsByEmployee',
    operation: 'Fetch shift assignment history for an employee',
  }),
  verifyToken,
  validate(employeeIdParamSchema, 'params'),
  getByEmployee
);

router.get(
  '/shift/:shiftId',
  setApiContext({
    module: 'EMPLOYEE_SHIFT_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET SHIFT ASSIGNMENTS BY SHIFT',
    controller: 'employeeShiftAssignmentController.getByShift',
    service: 'employeeShiftAssignmentService.getShiftAssignmentsByShift',
    operation: 'Fetch employees assigned to a specific shift',
  }),
  verifyToken,
  validate(shiftParamSchema, 'params'),
  getByShift
);

router.get(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_SHIFT_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET SHIFT ASSIGNMENT',
    controller: 'employeeShiftAssignmentController.getById',
    service: 'employeeShiftAssignmentService.getShiftAssignmentById',
    operation: 'Fetch single employee shift assignment by ID',
  }),
  verifyToken,
  validate(shiftAssignmentIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'EMPLOYEE_SHIFT_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'CREATE SHIFT ASSIGNMENT',
    controller: 'employeeShiftAssignmentController.create',
    service: 'employeeShiftAssignmentService.createShiftAssignment',
    operation: 'Assign an employee at a branch to a shift',
  }),
  verifyToken,
  validate(createShiftAssignmentSchema),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_SHIFT_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPDATE SHIFT ASSIGNMENT',
    controller: 'employeeShiftAssignmentController.update',
    service: 'employeeShiftAssignmentService.updateShiftAssignment',
    operation: 'Update an employee shift assignment',
  }),
  verifyToken,
  validate(shiftAssignmentIdParamSchema, 'params'),
  validate(updateShiftAssignmentSchema),
  update
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'EMPLOYEE_SHIFT_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPDATE SHIFT ASSIGNMENT STATUS',
    controller: 'employeeShiftAssignmentController.updateStatus',
    service: 'employeeShiftAssignmentService.updateShiftAssignmentStatus',
    operation: 'Activate or deactivate an employee shift assignment',
  }),
  verifyToken,
  validate(shiftAssignmentIdParamSchema, 'params'),
  validate(updateShiftAssignmentStatusSchema),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_SHIFT_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'DELETE SHIFT ASSIGNMENT',
    controller: 'employeeShiftAssignmentController.remove',
    service: 'employeeShiftAssignmentService.deleteShiftAssignment',
    operation: 'Delete an employee shift assignment',
  }),
  verifyToken,
  validate(shiftAssignmentIdParamSchema, 'params'),
  remove
);

export default router;
