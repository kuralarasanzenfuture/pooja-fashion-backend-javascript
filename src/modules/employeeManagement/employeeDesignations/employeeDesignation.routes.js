import { Router } from 'express';
import {
  getAll,
  getAllUnpaginated,
  getByDepartment,
  getStats,
  getById,
  create,
  seedDefaults,
  update,
  updateStatus,
  remove,
} from './employeeDesignation.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  designationIdParamSchema,
  designationDeptParamSchema,
  createDesignationSchema,
  seedDefaultDesignationsSchema,
  updateDesignationSchema,
  updateDesignationStatusSchema,
  getDesignationsQuerySchema,
} from './employeeDesignation.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'EMPLOYEE_DESIGNATION',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'LIST DESIGNATIONS',
    controller: 'employeeDesignationController.getAll',
    service: 'employeeDesignationService.getDesignations',
    operation: 'List employee designations with department info and pagination',
  }),
  verifyToken,
  validate(getDesignationsQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'EMPLOYEE_DESIGNATION',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET ALL DESIGNATIONS',
    controller: 'employeeDesignationController.getAllUnpaginated',
    service: 'employeeDesignationService.getAllDesignations',
    operation: 'Fetch all employee designations without pagination',
  }),
  verifyToken,
  validate(getDesignationsQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/stats',
  setApiContext({
    module: 'EMPLOYEE_DESIGNATION',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET DESIGNATION STATS',
    controller: 'employeeDesignationController.getStats',
    service: 'employeeDesignationService.getDesignationStats',
    operation: 'Fetch employee designation statistics',
  }),
  verifyToken,
  getStats
);

router.get(
  '/department/:departmentId',
  setApiContext({
    module: 'EMPLOYEE_DESIGNATION',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET DESIGNATIONS BY DEPARTMENT',
    controller: 'employeeDesignationController.getByDepartment',
    service: 'employeeDesignationService.getDesignationsByDepartment',
    operation: 'Fetch all designations assigned to a department',
  }),
  verifyToken,
  validate(designationDeptParamSchema, 'params'),
  getByDepartment
);

router.post(
  '/seed-defaults',
  setApiContext({
    module: 'EMPLOYEE_DESIGNATION',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'SEED DEFAULT DESIGNATIONS',
    controller: 'employeeDesignationController.seedDefaults',
    service: 'employeeDesignationService.seedDefaultDesignations',
    operation: 'Seed MANAGER, CASHIER, SALES-EXEC, STORE-KEEPER, ACCOUNTANT & SUPERVISOR designations',
  }),
  verifyToken,
  validate(seedDefaultDesignationsSchema),
  seedDefaults
);

router.get(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_DESIGNATION',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET DESIGNATION',
    controller: 'employeeDesignationController.getById',
    service: 'employeeDesignationService.getDesignationById',
    operation: 'Fetch employee designation details by ID',
  }),
  verifyToken,
  validate(designationIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'EMPLOYEE_DESIGNATION',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'CREATE DESIGNATION',
    controller: 'employeeDesignationController.create',
    service: 'employeeDesignationService.createDesignation',
    operation: 'Create an employee designation / role title',
  }),
  verifyToken,
  validate(createDesignationSchema),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_DESIGNATION',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPDATE DESIGNATION',
    controller: 'employeeDesignationController.update',
    service: 'employeeDesignationService.updateDesignation',
    operation: 'Update employee designation details',
  }),
  verifyToken,
  validate(designationIdParamSchema, 'params'),
  validate(updateDesignationSchema),
  update
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'EMPLOYEE_DESIGNATION',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPDATE DESIGNATION STATUS',
    controller: 'employeeDesignationController.updateStatus',
    service: 'employeeDesignationService.updateDesignationStatus',
    operation: 'Activate or deactivate an employee designation',
  }),
  verifyToken,
  validate(designationIdParamSchema, 'params'),
  validate(updateDesignationStatusSchema),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_DESIGNATION',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'DELETE DESIGNATION',
    controller: 'employeeDesignationController.remove',
    service: 'employeeDesignationService.deleteDesignation',
    operation: 'Delete unreferenced employee designation',
  }),
  verifyToken,
  validate(designationIdParamSchema, 'params'),
  remove
);

export default router;
