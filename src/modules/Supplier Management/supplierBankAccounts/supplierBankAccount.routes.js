import { Router } from 'express';
import {
  getAll,
  getBySupplierId,
  getById,
  create,
  update,
  setPrimary,
  updateStatus,
  remove,
} from './supplierBankAccount.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { supplierIdParamSchema } from '../shared/supplierManagement.validation.js';
import {
  supplierBankAccountIdParamSchema,
  createSupplierBankAccountSchema,
  updateSupplierBankAccountSchema,
  updateSupplierBankAccountStatusSchema,
  getSupplierBankAccountsQuerySchema,
} from './supplierBankAccount.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'SUPPLIER_BANK_ACCOUNT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'LIST SUPPLIER BANK ACCOUNTS',
    controller: 'supplierBankAccountController.getAll',
    service: 'supplierBankAccountService.getSupplierBankAccounts',
    operation: 'List supplier bank accounts with filters and pagination',
  }),
  verifyToken,
  validate(getSupplierBankAccountsQuerySchema, 'query'),
  getAll
);

router.get(
  '/supplier/:supplierId',
  setApiContext({
    module: 'SUPPLIER_BANK_ACCOUNT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'GET BANK ACCOUNTS BY SUPPLIER',
    controller: 'supplierBankAccountController.getBySupplierId',
    service: 'supplierBankAccountService.getSupplierBankAccountsBySupplierId',
    operation: 'Fetch all bank accounts for a supplier',
  }),
  verifyToken,
  validate(supplierIdParamSchema, 'params'),
  getBySupplierId
);

router.get(
  '/:id',
  setApiContext({
    module: 'SUPPLIER_BANK_ACCOUNT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'GET SUPPLIER BANK ACCOUNT BY ID',
    controller: 'supplierBankAccountController.getById',
    service: 'supplierBankAccountService.getSupplierBankAccountById',
    operation: 'Fetch single supplier bank account by ID',
  }),
  verifyToken,
  validate(supplierBankAccountIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'SUPPLIER_BANK_ACCOUNT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'CREATE SUPPLIER BANK ACCOUNT',
    controller: 'supplierBankAccountController.create',
    service: 'supplierBankAccountService.createSupplierBankAccount',
    operation: 'Create new supplier bank account with atomic primary flag',
  }),
  verifyToken,
  validate(createSupplierBankAccountSchema, 'body'),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'SUPPLIER_BANK_ACCOUNT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'UPDATE SUPPLIER BANK ACCOUNT',
    controller: 'supplierBankAccountController.update',
    service: 'supplierBankAccountService.updateSupplierBankAccount',
    operation: 'Update existing supplier bank account',
  }),
  verifyToken,
  validate(supplierBankAccountIdParamSchema, 'params'),
  validate(updateSupplierBankAccountSchema, 'body'),
  update
);

router.patch(
  '/:id/set-primary',
  setApiContext({
    module: 'SUPPLIER_BANK_ACCOUNT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'SET PRIMARY SUPPLIER BANK ACCOUNT',
    controller: 'supplierBankAccountController.setPrimary',
    service: 'supplierBankAccountService.setPrimarySupplierBankAccount',
    operation: 'Set bank account as primary settlement account for supplier',
  }),
  verifyToken,
  validate(supplierBankAccountIdParamSchema, 'params'),
  setPrimary
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'SUPPLIER_BANK_ACCOUNT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'UPDATE SUPPLIER BANK ACCOUNT STATUS',
    controller: 'supplierBankAccountController.updateStatus',
    service: 'supplierBankAccountService.updateSupplierBankAccountStatus',
    operation: 'Activate or deactivate supplier bank account',
  }),
  verifyToken,
  validate(supplierBankAccountIdParamSchema, 'params'),
  validate(updateSupplierBankAccountStatusSchema, 'body'),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'SUPPLIER_BANK_ACCOUNT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'DELETE SUPPLIER BANK ACCOUNT',
    controller: 'supplierBankAccountController.remove',
    service: 'supplierBankAccountService.deleteSupplierBankAccount',
    operation: 'Delete supplier bank account',
  }),
  verifyToken,
  validate(supplierBankAccountIdParamSchema, 'params'),
  remove
);

export default router;

