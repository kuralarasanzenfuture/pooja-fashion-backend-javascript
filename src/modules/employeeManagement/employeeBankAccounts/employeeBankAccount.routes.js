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
} from './employeeBankAccount.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { employeeIdParamSchema } from '../shared/employeeManagement.validation.js';
import {
  employeeBankAccountIdParamSchema,
  createEmployeeBankAccountSchema,
  updateEmployeeBankAccountSchema,
  updateEmployeeBankAccountStatusSchema,
  getEmployeeBankAccountsQuerySchema,
} from './employeeBankAccount.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'EMPLOYEE_BANK_ACCOUNT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'LIST EMPLOYEE BANK ACCOUNTS',
    controller: 'employeeBankAccountController.getAll',
    service: 'employeeBankAccountService.getEmployeeBankAccounts',
    operation: 'List employee salary/bank accounts with masked numbers and pagination',
  }),
  verifyToken,
  validate(getEmployeeBankAccountsQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'EMPLOYEE_BANK_ACCOUNT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET ALL EMPLOYEE BANK ACCOUNTS',
    controller: 'employeeBankAccountController.getAllUnpaginated',
    service: 'employeeBankAccountService.getAllEmployeeBankAccounts',
    operation: 'Fetch all employee bank accounts without pagination',
  }),
  verifyToken,
  validate(getEmployeeBankAccountsQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/employee/:employeeId',
  setApiContext({
    module: 'EMPLOYEE_BANK_ACCOUNT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET BANK ACCOUNTS BY EMPLOYEE',
    controller: 'employeeBankAccountController.getByEmployee',
    service: 'employeeBankAccountService.getEmployeeBankAccountsByEmployee',
    operation: 'Fetch all bank accounts linked to an employee',
  }),
  verifyToken,
  validate(employeeIdParamSchema, 'params'),
  getByEmployee
);

router.get(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_BANK_ACCOUNT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'GET EMPLOYEE BANK ACCOUNT',
    controller: 'employeeBankAccountController.getById',
    service: 'employeeBankAccountService.getEmployeeBankAccountById',
    operation: 'Fetch employee bank account details by ID',
  }),
  verifyToken,
  validate(employeeBankAccountIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'EMPLOYEE_BANK_ACCOUNT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'CREATE EMPLOYEE BANK ACCOUNT',
    controller: 'employeeBankAccountController.create',
    service: 'employeeBankAccountService.createEmployeeBankAccount',
    operation: 'Create encrypted employee salary/bank account',
  }),
  verifyToken,
  validate(createEmployeeBankAccountSchema),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_BANK_ACCOUNT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPDATE EMPLOYEE BANK ACCOUNT',
    controller: 'employeeBankAccountController.update',
    service: 'employeeBankAccountService.updateEmployeeBankAccount',
    operation: 'Update employee bank account details',
  }),
  verifyToken,
  validate(employeeBankAccountIdParamSchema, 'params'),
  validate(updateEmployeeBankAccountSchema),
  update
);

router.patch(
  '/:id/primary',
  setApiContext({
    module: 'EMPLOYEE_BANK_ACCOUNT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'SET PRIMARY EMPLOYEE BANK ACCOUNT',
    controller: 'employeeBankAccountController.setPrimary',
    service: 'employeeBankAccountService.setPrimaryEmployeeBankAccount',
    operation: 'Mark an active bank account as primary salary account',
  }),
  verifyToken,
  validate(employeeBankAccountIdParamSchema, 'params'),
  setPrimary
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'EMPLOYEE_BANK_ACCOUNT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'UPDATE EMPLOYEE BANK ACCOUNT STATUS',
    controller: 'employeeBankAccountController.updateStatus',
    service: 'employeeBankAccountService.updateEmployeeBankAccountStatus',
    operation: 'Activate or deactivate an employee bank account',
  }),
  verifyToken,
  validate(employeeBankAccountIdParamSchema, 'params'),
  validate(updateEmployeeBankAccountStatusSchema),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'EMPLOYEE_BANK_ACCOUNT',
    category: 'EMPLOYEE MANAGEMENT',
    subcategory: 'DELETE EMPLOYEE BANK ACCOUNT',
    controller: 'employeeBankAccountController.remove',
    service: 'employeeBankAccountService.deleteEmployeeBankAccount',
    operation: 'Delete an employee bank account',
  }),
  verifyToken,
  validate(employeeBankAccountIdParamSchema, 'params'),
  remove
);

export default router;
