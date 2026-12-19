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
} from './department.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  departmentIdParamSchema,
  createDepartmentSchema,
  seedDefaultDepartmentsSchema,
  updateDepartmentSchema,
  updateDepartmentStatusSchema,
  getDepartmentsQuerySchema,
} from './department.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'DEPARTMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'LIST DEPARTMENTS',
    controller: 'departmentController.getAll',
    service: 'departmentService.getDepartments',
    operation: 'List company departments with pagination and search',
  }),
  verifyToken,
  validate(getDepartmentsQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'DEPARTMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET ALL DEPARTMENTS',
    controller: 'departmentController.getAllUnpaginated',
    service: 'departmentService.getAllDepartments',
    operation: 'Fetch all departments without pagination',
  }),
  verifyToken,
  validate(getDepartmentsQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/stats',
  setApiContext({
    module: 'DEPARTMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET DEPARTMENT STATS',
    controller: 'departmentController.getStats',
    service: 'departmentService.getDepartmentStats',
    operation: 'Fetch active/inactive department counts',
  }),
  verifyToken,
  getStats
);

router.post(
  '/seed-defaults',
  setApiContext({
    module: 'DEPARTMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'SEED DEFAULT DEPARTMENTS',
    controller: 'departmentController.seedDefaults',
    service: 'departmentService.seedDefaultDepartments',
    operation: 'Seed SALES, BILLING, INVENTORY, ACCOUNTS & ADMIN departments',
  }),
  verifyToken,
  validate(seedDefaultDepartmentsSchema),
  seedDefaults
);

router.get(
  '/:id',
  setApiContext({
    module: 'DEPARTMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET DEPARTMENT',
    controller: 'departmentController.getById',
    service: 'departmentService.getDepartmentById',
    operation: 'Fetch department details by ID',
  }),
  verifyToken,
  validate(departmentIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'DEPARTMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'CREATE DEPARTMENT',
    controller: 'departmentController.create',
    service: 'departmentService.createDepartment',
    operation: 'Create a company department',
  }),
  verifyToken,
  validate(createDepartmentSchema),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'DEPARTMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPDATE DEPARTMENT',
    controller: 'departmentController.update',
    service: 'departmentService.updateDepartment',
    operation: 'Update department details',
  }),
  verifyToken,
  validate(departmentIdParamSchema, 'params'),
  validate(updateDepartmentSchema),
  update
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'DEPARTMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPDATE DEPARTMENT STATUS',
    controller: 'departmentController.updateStatus',
    service: 'departmentService.updateDepartmentStatus',
    operation: 'Activate or deactivate a department',
  }),
  verifyToken,
  validate(departmentIdParamSchema, 'params'),
  validate(updateDepartmentStatusSchema),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'DEPARTMENT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'DELETE DEPARTMENT',
    controller: 'departmentController.remove',
    service: 'departmentService.deleteDepartment',
    operation: 'Delete unreferenced department',
  }),
  verifyToken,
  validate(departmentIdParamSchema, 'params'),
  remove
);

export default router;
