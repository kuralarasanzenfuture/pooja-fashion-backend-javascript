import { Router } from 'express';
import {
  getAll,
  getBySupplierId,
  getById,
  create,
  update,
  setDefaultBilling,
  setDefaultShipping,
  updateStatus,
  remove,
} from './supplierAddress.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { supplierIdParamSchema } from '../shared/supplierManagement.validation.js';
import {
  supplierAddressIdParamSchema,
  createSupplierAddressSchema,
  updateSupplierAddressSchema,
  updateSupplierAddressStatusSchema,
  getSupplierAddressesQuerySchema,
} from './supplierAddress.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'SUPPLIER_ADDRESS',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'LIST SUPPLIER ADDRESSES',
    controller: 'supplierAddressController.getAll',
    service: 'supplierAddressService.getSupplierAddresses',
    operation: 'List supplier office, billing, and warehouse addresses',
  }),
  verifyToken,
  validate(getSupplierAddressesQuerySchema, 'query'),
  getAll
);

router.get(
  '/supplier/:supplierId',
  setApiContext({
    module: 'SUPPLIER_ADDRESS',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'GET ADDRESSES BY SUPPLIER',
    controller: 'supplierAddressController.getBySupplierId',
    service: 'supplierAddressService.getSupplierAddressesBySupplierId',
    operation: 'Fetch all addresses for a supplier',
  }),
  verifyToken,
  validate(supplierIdParamSchema, 'params'),
  getBySupplierId
);

router.get(
  '/:id',
  setApiContext({
    module: 'SUPPLIER_ADDRESS',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'GET SUPPLIER ADDRESS BY ID',
    controller: 'supplierAddressController.getById',
    service: 'supplierAddressService.getSupplierAddressById',
    operation: 'Fetch single supplier address by ID',
  }),
  verifyToken,
  validate(supplierAddressIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'SUPPLIER_ADDRESS',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'CREATE SUPPLIER ADDRESS',
    controller: 'supplierAddressController.create',
    service: 'supplierAddressService.createSupplierAddress',
    operation: 'Create new address for supplier',
  }),
  verifyToken,
  validate(createSupplierAddressSchema, 'body'),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'SUPPLIER_ADDRESS',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'UPDATE SUPPLIER ADDRESS',
    controller: 'supplierAddressController.update',
    service: 'supplierAddressService.updateSupplierAddress',
    operation: 'Update existing supplier address',
  }),
  verifyToken,
  validate(supplierAddressIdParamSchema, 'params'),
  validate(updateSupplierAddressSchema, 'body'),
  update
);

router.patch(
  '/:id/default-billing',
  setApiContext({
    module: 'SUPPLIER_ADDRESS',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'SET DEFAULT BILLING ADDRESS',
    controller: 'supplierAddressController.setDefaultBilling',
    service: 'supplierAddressService.setDefaultBillingAddress',
    operation: 'Set address as default billing address',
  }),
  verifyToken,
  validate(supplierAddressIdParamSchema, 'params'),
  setDefaultBilling
);

router.patch(
  '/:id/default-shipping',
  setApiContext({
    module: 'SUPPLIER_ADDRESS',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'SET DEFAULT SHIPPING ADDRESS',
    controller: 'supplierAddressController.setDefaultShipping',
    service: 'supplierAddressService.setDefaultShippingAddress',
    operation: 'Set address as default shipping/warehouse address',
  }),
  verifyToken,
  validate(supplierAddressIdParamSchema, 'params'),
  setDefaultShipping
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'SUPPLIER_ADDRESS',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'UPDATE SUPPLIER ADDRESS STATUS',
    controller: 'supplierAddressController.updateStatus',
    service: 'supplierAddressService.updateSupplierAddressStatus',
    operation: 'Activate or deactivate supplier address',
  }),
  verifyToken,
  validate(supplierAddressIdParamSchema, 'params'),
  validate(updateSupplierAddressStatusSchema, 'body'),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'SUPPLIER_ADDRESS',
    category: 'SUPPLIER MANAGEMENT',
    subcategory: 'DELETE SUPPLIER ADDRESS',
    controller: 'supplierAddressController.remove',
    service: 'supplierAddressService.deleteSupplierAddress',
    operation: 'Delete supplier address',
  }),
  verifyToken,
  validate(supplierAddressIdParamSchema, 'params'),
  remove
);

export default router;

