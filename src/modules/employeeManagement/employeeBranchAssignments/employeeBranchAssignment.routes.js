import { Router } from 'express';
import {
  getAll,
  getAllUnpaginated,
  getByEmployee,
  getById,
  create,
  update,
  setPrimary,
  updateStatus,
  remove,
} from './employeeBranchAssignment.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { employeeIdParamSchema } from '../shared/employeeManagement.validation.js';
import {
  branchAssignmentIdParamSchema,
  createBranchAssignmentSchema,
  updateBranchAssignmentSchema,
  updateBranchAssignmentStatusSchema,
  getBranchAssignmentsQuerySchema,
} from './employeeBranchAssignment.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'EMPLOYEE_BRANCH_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'LIST BRANCH ASSIGNMENTS',
    controller: 'employeeBranchAssignmentController.getAll',
    service: 'employeeBranchAssignmentService.getBranchAssignments',
    operation: 'List employee branch assignments and history',
  }),
  verifyToken,
  validate(getBranchAssignmentsQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'EMPLOYEE_BRANCH_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET ALL BRANCH ASSIGNMENTS',
    controller: 'employeeBranchAssignmentController.getAllUnpaginated',
    service: 'employeeBranchAssignmentService.getAllBranchAssignments',
    operation: 'Fetch all employee branch assignments without pagination',
  }),
  verifyToken,
  validate(getBranchAssignmentsQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/employee/:employeeId',
  setApiContext({
    module: 'EMPLOYEE_BRANCH_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET BRANCHES BY EMPLOYEE',
    controller: 'employeeBranchAssignmentController.getByEmployee',
    service: 'employeeBranchAssignmentService.getBranchAssignmentsByEmployee',
    operation: 'Fetch branch assignment history for an employee',
  }),
  verifyToken,
  validate(employeeIdParamSchema, 'params'),
  getByEmployee
);

router.get(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_BRANCH_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET BRANCH ASSIGNMENT',
    controller: 'employeeBranchAssignmentController.getById',
    service: 'employeeBranchAssignmentService.getBranchAssignmentById',
    operation: 'Fetch branch assignment by ID',
  }),
  verifyToken,
  validate(branchAssignmentIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'EMPLOYEE_BRANCH_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'CREATE BRANCH ASSIGNMENT',
    controller: 'employeeBranchAssignmentController.create',
    service: 'employeeBranchAssignmentService.createBranchAssignment',
    operation: 'Assign an employee to a branch',
  }),
  verifyToken,
  validate(createBranchAssignmentSchema),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_BRANCH_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPDATE BRANCH ASSIGNMENT',
    controller: 'employeeBranchAssignmentController.update',
    service: 'employeeBranchAssignmentService.updateBranchAssignment',
    operation: 'Update an employee branch assignment',
  }),
  verifyToken,
  validate(branchAssignmentIdParamSchema, 'params'),
  validate(updateBranchAssignmentSchema),
  update
);

router.patch(
  '/:id/primary',
  setApiContext({
    module: 'EMPLOYEE_BRANCH_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'SET PRIMARY BRANCH ASSIGNMENT',
    controller: 'employeeBranchAssignmentController.setPrimary',
    service: 'employeeBranchAssignmentService.setPrimaryBranchAssignment',
    operation: 'Set assignment as the employee primary branch',
  }),
  verifyToken,
  validate(branchAssignmentIdParamSchema, 'params'),
  setPrimary
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'EMPLOYEE_BRANCH_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPDATE BRANCH ASSIGNMENT STATUS',
    controller: 'employeeBranchAssignmentController.updateStatus',
    service: 'employeeBranchAssignmentService.updateBranchAssignmentStatus',
    operation: 'Activate or deactivate an employee branch assignment',
  }),
  verifyToken,
  validate(branchAssignmentIdParamSchema, 'params'),
  validate(updateBranchAssignmentStatusSchema),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_BRANCH_ASSIGNMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'DELETE BRANCH ASSIGNMENT',
    controller: 'employeeBranchAssignmentController.remove',
    service: 'employeeBranchAssignmentService.deleteBranchAssignment',
    operation: 'Delete an employee branch assignment',
  }),
  verifyToken,
  validate(branchAssignmentIdParamSchema, 'params'),
  remove
);

export default router;
