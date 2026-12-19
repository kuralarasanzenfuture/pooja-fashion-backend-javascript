import { Router } from 'express';
import {
  getAll,
  getAllUnpaginated,
  getStats,
  checkCode,
  getByCode,
  getSummary,
  getById,
  create,
  update,
  uploadPhoto,
  deletePhoto,
  updateStatus,
  remove,
} from './employee.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { handleEmployeePhotoUpload } from '../../../middlewares/employeeUpload.middleware.js';
import {
  employeeIdParamSchema,
  employeeCodeParamSchema,
  createEmployeeSchema,
  updateEmployeeSchema,
  updateEmployeeStatusSchema,
  getEmployeesQuerySchema,
  checkEmployeeCodeQuerySchema,
} from './employee.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'EMPLOYEE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'LIST EMPLOYEES',
    controller: 'employeeController.getAll',
    service: 'employeeService.getEmployees',
    operation: 'List employees with filters, primary branch, department, designation, and pagination',
  }),
  verifyToken,
  validate(getEmployeesQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'EMPLOYEE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET ALL EMPLOYEES',
    controller: 'employeeController.getAllUnpaginated',
    service: 'employeeService.getAllEmployees',
    operation: 'Fetch all employees without pagination',
  }),
  verifyToken,
  validate(getEmployeesQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/stats',
  setApiContext({
    module: 'EMPLOYEE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET EMPLOYEE STATS',
    controller: 'employeeController.getStats',
    service: 'employeeService.getEmployeeStats',
    operation: 'Fetch employee counts grouped by status and employment type',
  }),
  verifyToken,
  getStats
);

router.get(
  '/check-code',
  setApiContext({
    module: 'EMPLOYEE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'CHECK EMPLOYEE CODE',
    controller: 'employeeController.checkCode',
    service: 'employeeService.checkEmployeeCode',
    operation: 'Check employee_code availability in company',
  }),
  verifyToken,
  validate(checkEmployeeCodeQuerySchema, 'query'),
  checkCode
);

router.get(
  '/code/:companyId/:employeeCode',
  setApiContext({
    module: 'EMPLOYEE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET EMPLOYEE BY CODE',
    controller: 'employeeController.getByCode',
    service: 'employeeService.getEmployeeByCode',
    operation: 'Fetch employee by company ID and employee code',
  }),
  verifyToken,
  validate(employeeCodeParamSchema, 'params'),
  getByCode
);

router.get(
  '/:id/summary',
  setApiContext({
    module: 'EMPLOYEE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET EMPLOYEE SUMMARY',
    controller: 'employeeController.getSummary',
    service: 'employeeService.getEmployeeSummaryById',
    operation: 'Fetch complete employee 360 profile including branches, emergency contacts, bank accounts, and documents',
  }),
  verifyToken,
  validate(employeeIdParamSchema, 'params'),
  getSummary
);

router.get(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET EMPLOYEE',
    controller: 'employeeController.getById',
    service: 'employeeService.getEmployeeById',
    operation: 'Fetch employee profile by ID',
  }),
  verifyToken,
  validate(employeeIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'EMPLOYEE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'CREATE EMPLOYEE',
    controller: 'employeeController.create',
    service: 'employeeService.createEmployee',
    operation: 'Create employee with optional photo upload and inline branches/contacts/bank accounts',
  }),
  verifyToken,
  handleEmployeePhotoUpload,
  validate(createEmployeeSchema),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPDATE EMPLOYEE',
    controller: 'employeeController.update',
    service: 'employeeService.updateEmployee',
    operation: 'Update employee details and optional profile photo',
  }),
  verifyToken,
  handleEmployeePhotoUpload,
  validate(employeeIdParamSchema, 'params'),
  validate(updateEmployeeSchema),
  update
);

router.post(
  '/:id/photo',
  setApiContext({
    module: 'EMPLOYEE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPLOAD EMPLOYEE PHOTO',
    controller: 'employeeController.uploadPhoto',
    service: 'employeeService.uploadEmployeePhoto',
    operation: 'Upload or replace employee profile image',
  }),
  verifyToken,
  handleEmployeePhotoUpload,
  validate(employeeIdParamSchema, 'params'),
  uploadPhoto
);

router.delete(
  '/:id/photo',
  setApiContext({
    module: 'EMPLOYEE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'DELETE EMPLOYEE PHOTO',
    controller: 'employeeController.deletePhoto',
    service: 'employeeService.deleteEmployeePhoto',
    operation: 'Remove employee profile image',
  }),
  verifyToken,
  validate(employeeIdParamSchema, 'params'),
  deletePhoto
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'EMPLOYEE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPDATE EMPLOYEE STATUS',
    controller: 'employeeController.updateStatus',
    service: 'employeeService.updateEmployeeStatus',
    operation: 'Update employee employment status',
  }),
  verifyToken,
  validate(employeeIdParamSchema, 'params'),
  validate(updateEmployeeStatusSchema),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'DELETE EMPLOYEE',
    controller: 'employeeController.remove',
    service: 'employeeService.deleteEmployee',
    operation: 'Delete an unreferenced employee record',
  }),
  verifyToken,
  validate(employeeIdParamSchema, 'params'),
  remove
);

export default router;
