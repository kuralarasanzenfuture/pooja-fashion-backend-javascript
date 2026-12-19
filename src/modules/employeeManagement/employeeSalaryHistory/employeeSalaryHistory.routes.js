import { Router } from 'express';
import {
  getAll,
  getAllUnpaginated,
  getStats,
  getByEmployee,
  getCurrentByEmployee,
  getById,
  create,
  update,
  remove,
} from './employeeSalaryHistory.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { employeeIdParamSchema } from '../shared/employeeManagement.validation.js';
import {
  salaryHistoryIdParamSchema,
  createSalaryHistorySchema,
  updateSalaryHistorySchema,
  getSalaryHistoryQuerySchema,
} from './employeeSalaryHistory.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'EMPLOYEE_SALARY_HISTORY',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'LIST SALARY HISTORY',
    controller: 'employeeSalaryHistoryController.getAll',
    service: 'employeeSalaryHistoryService.getSalaryHistory',
    operation: 'List employee salary revisions with pagination and filters',
  }),
  verifyToken,
  validate(getSalaryHistoryQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'EMPLOYEE_SALARY_HISTORY',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET ALL SALARY HISTORY',
    controller: 'employeeSalaryHistoryController.getAllUnpaginated',
    service: 'employeeSalaryHistoryService.getAllSalaryHistory',
    operation: 'Fetch all employee salary history records without pagination',
  }),
  verifyToken,
  validate(getSalaryHistoryQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/stats',
  setApiContext({
    module: 'EMPLOYEE_SALARY_HISTORY',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET SALARY STATS',
    controller: 'employeeSalaryHistoryController.getStats',
    service: 'employeeSalaryHistoryService.getSalaryStats',
    operation: 'Fetch employee payroll/salary structure summary statistics',
  }),
  verifyToken,
  getStats
);

router.get(
  '/employee/:employeeId/current',
  setApiContext({
    module: 'EMPLOYEE_SALARY_HISTORY',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET CURRENT EMPLOYEE SALARY',
    controller: 'employeeSalaryHistoryController.getCurrentByEmployee',
    service: 'employeeSalaryHistoryService.getCurrentSalaryByEmployee',
    operation: 'Fetch current active salary record for an employee',
  }),
  verifyToken,
  validate(employeeIdParamSchema, 'params'),
  getCurrentByEmployee
);

router.get(
  '/employee/:employeeId',
  setApiContext({
    module: 'EMPLOYEE_SALARY_HISTORY',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET SALARY HISTORY BY EMPLOYEE',
    controller: 'employeeSalaryHistoryController.getByEmployee',
    service: 'employeeSalaryHistoryService.getSalaryHistoryByEmployee',
    operation: 'Fetch full salary revision history for an employee',
  }),
  verifyToken,
  validate(employeeIdParamSchema, 'params'),
  getByEmployee
);

router.get(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_SALARY_HISTORY',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET SALARY HISTORY RECORD',
    controller: 'employeeSalaryHistoryController.getById',
    service: 'employeeSalaryHistoryService.getSalaryHistoryById',
    operation: 'Fetch single employee salary revision record by ID',
  }),
  verifyToken,
  validate(salaryHistoryIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'EMPLOYEE_SALARY_HISTORY',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'CREATE SALARY REVISION',
    controller: 'employeeSalaryHistoryController.create',
    service: 'employeeSalaryHistoryService.createSalaryHistory',
    operation: 'Create employee salary structure or revision',
  }),
  verifyToken,
  validate(createSalaryHistorySchema),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_SALARY_HISTORY',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPDATE SALARY REVISION',
    controller: 'employeeSalaryHistoryController.update',
    service: 'employeeSalaryHistoryService.updateSalaryHistory',
    operation: 'Update employee salary revision details',
  }),
  verifyToken,
  validate(salaryHistoryIdParamSchema, 'params'),
  validate(updateSalaryHistorySchema),
  update
);

router.delete(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_SALARY_HISTORY',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'DELETE SALARY REVISION',
    controller: 'employeeSalaryHistoryController.remove',
    service: 'employeeSalaryHistoryService.deleteSalaryHistory',
    operation: 'Delete an employee salary history record',
  }),
  verifyToken,
  validate(salaryHistoryIdParamSchema, 'params'),
  remove
);

export default router;
