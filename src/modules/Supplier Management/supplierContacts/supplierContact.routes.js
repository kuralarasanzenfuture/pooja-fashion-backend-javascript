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
} from './supplierContact.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { supplierIdParamSchema } from '../shared/supplierManagement.validation.js';
import {
  supplierContactIdParamSchema,
  createSupplierContactSchema,
  updateSupplierContactSchema,
  updateSupplierContactStatusSchema,
  getSupplierContactsQuerySchema,
} from './supplierContact.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'SUPPLIER_CONTACT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'LIST SUPPLIER CONTACTS',
    controller: 'supplierContactController.getAll',
    service: 'supplierContactService.getSupplierContacts',
    operation: 'List supplier contact persons with filters and pagination',
  }),
  verifyToken,
  validate(getSupplierContactsQuerySchema, 'query'),
  getAll
);

router.get(
  '/supplier/:supplierId',
  setApiContext({
    module: 'SUPPLIER_CONTACT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'GET CONTACTS BY SUPPLIER',
    controller: 'supplierContactController.getBySupplierId',
    service: 'supplierContactService.getSupplierContactsBySupplierId',
    operation: 'Fetch all contact persons for a supplier',
  }),
  verifyToken,
  validate(supplierIdParamSchema, 'params'),
  getBySupplierId
);

router.get(
  '/:id',
  setApiContext({
    module: 'SUPPLIER_CONTACT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'GET SUPPLIER CONTACT BY ID',
    controller: 'supplierContactController.getById',
    service: 'supplierContactService.getSupplierContactById',
    operation: 'Fetch single supplier contact by ID',
  }),
  verifyToken,
  validate(supplierContactIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'SUPPLIER_CONTACT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'CREATE SUPPLIER CONTACT',
    controller: 'supplierContactController.create',
    service: 'supplierContactService.createSupplierContact',
    operation: 'Create new contact person for supplier',
  }),
  verifyToken,
  validate(createSupplierContactSchema, 'body'),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'SUPPLIER_CONTACT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'UPDATE SUPPLIER CONTACT',
    controller: 'supplierContactController.update',
    service: 'supplierContactService.updateSupplierContact',
    operation: 'Update existing supplier contact person',
  }),
  verifyToken,
  validate(supplierContactIdParamSchema, 'params'),
  validate(updateSupplierContactSchema, 'body'),
  update
);

router.patch(
  '/:id/set-primary',
  setApiContext({
    module: 'SUPPLIER_CONTACT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'SET PRIMARY SUPPLIER CONTACT',
    controller: 'supplierContactController.setPrimary',
    service: 'supplierContactService.setPrimarySupplierContact',
    operation: 'Set contact person as primary contact for supplier',
  }),
  verifyToken,
  validate(supplierContactIdParamSchema, 'params'),
  setPrimary
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'SUPPLIER_CONTACT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'UPDATE SUPPLIER CONTACT STATUS',
    controller: 'supplierContactController.updateStatus',
    service: 'supplierContactService.updateSupplierContactStatus',
    operation: 'Activate or deactivate supplier contact person',
  }),
  verifyToken,
  validate(supplierContactIdParamSchema, 'params'),
  validate(updateSupplierContactStatusSchema, 'body'),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'SUPPLIER_CONTACT',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'DELETE SUPPLIER CONTACT',
    controller: 'supplierContactController.remove',
    service: 'supplierContactService.deleteSupplierContact',
    operation: 'Delete supplier contact person',
  }),
  verifyToken,
  validate(supplierContactIdParamSchema, 'params'),
  remove
);

export default router;

