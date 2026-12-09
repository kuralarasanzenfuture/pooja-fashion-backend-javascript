import { Router } from 'express';
import {
  getAll,
  getByCustomerId,
  getById,
  create,
  update,
  setDefaultBilling,
  setDefaultShipping,
  updateStatus,
  remove,
} from './customerAddress.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { customerIdParamSchema } from '../shared/customerManagement.validation.js';
import {
  customerAddressIdParamSchema,
  createCustomerAddressSchema,
  updateCustomerAddressSchema,
  updateCustomerAddressStatusSchema,
  getCustomerAddressesQuerySchema,
} from './customerAddress.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'CUSTOMER_ADDRESS',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'LIST CUSTOMER ADDRESSES',
    controller: 'customerAddressController.getAll',
    service: 'customerAddressService.getCustomerAddresses',
    operation: 'List customer billing and shipping addresses',
  }),
  verifyToken,
  validate(getCustomerAddressesQuerySchema, 'query'),
  getAll
);

router.get(
  '/customer/:customerId',
  setApiContext({
    module: 'CUSTOMER_ADDRESS',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET ADDRESSES BY CUSTOMER',
    controller: 'customerAddressController.getByCustomerId',
    service: 'customerAddressService.getCustomerAddressesByCustomerId',
    operation: 'Fetch all billing and shipping addresses for a customer',
  }),
  verifyToken,
  validate(customerIdParamSchema, 'params'),
  getByCustomerId
);

router.get(
  '/:id',
  setApiContext({
    module: 'CUSTOMER_ADDRESS',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET CUSTOMER ADDRESS BY ID',
    controller: 'customerAddressController.getById',
    service: 'customerAddressService.getCustomerAddressById',
    operation: 'Fetch single customer address by ID',
  }),
  verifyToken,
  validate(customerAddressIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'CUSTOMER_ADDRESS',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'CREATE CUSTOMER ADDRESS',
    controller: 'customerAddressController.create',
    service: 'customerAddressService.createCustomerAddress',
    operation: 'Create new billing/shipping address for customer',
  }),
  verifyToken,
  validate(createCustomerAddressSchema, 'body'),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'CUSTOMER_ADDRESS',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'UPDATE CUSTOMER ADDRESS',
    controller: 'customerAddressController.update',
    service: 'customerAddressService.updateCustomerAddress',
    operation: 'Update existing customer address',
  }),
  verifyToken,
  validate(customerAddressIdParamSchema, 'params'),
  validate(updateCustomerAddressSchema, 'body'),
  update
);

router.patch(
  '/:id/default-billing',
  setApiContext({
    module: 'CUSTOMER_ADDRESS',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'SET DEFAULT BILLING ADDRESS',
    controller: 'customerAddressController.setDefaultBilling',
    service: 'customerAddressService.setDefaultBillingAddress',
    operation: 'Set address as default billing address',
  }),
  verifyToken,
  validate(customerAddressIdParamSchema, 'params'),
  setDefaultBilling
);

router.patch(
  '/:id/default-shipping',
  setApiContext({
    module: 'CUSTOMER_ADDRESS',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'SET DEFAULT SHIPPING ADDRESS',
    controller: 'customerAddressController.setDefaultShipping',
    service: 'customerAddressService.setDefaultShippingAddress',
    operation: 'Set address as default shipping address',
  }),
  verifyToken,
  validate(customerAddressIdParamSchema, 'params'),
  setDefaultShipping
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'CUSTOMER_ADDRESS',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'UPDATE CUSTOMER ADDRESS STATUS',
    controller: 'customerAddressController.updateStatus',
    service: 'customerAddressService.updateCustomerAddressStatus',
    operation: 'Activate or deactivate customer address',
  }),
  verifyToken,
  validate(customerAddressIdParamSchema, 'params'),
  validate(updateCustomerAddressStatusSchema, 'body'),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'CUSTOMER_ADDRESS',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'DELETE CUSTOMER ADDRESS',
    controller: 'customerAddressController.remove',
    service: 'customerAddressService.deleteCustomerAddress',
    operation: 'Delete customer address',
  }),
  verifyToken,
  validate(customerAddressIdParamSchema, 'params'),
  remove
);

export default router;

