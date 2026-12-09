import { Router } from 'express';
import {
  getAll,
  getByCustomerId,
  getById,
  create,
  update,
  setPrimary,
  updateStatus,
  remove,
} from './customerContact.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { customerIdParamSchema } from '../shared/customerManagement.validation.js';
import {
  customerContactIdParamSchema,
  createCustomerContactSchema,
  updateCustomerContactSchema,
  updateCustomerContactStatusSchema,
  getCustomerContactsQuerySchema,
} from './customerContact.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'CUSTOMER_CONTACT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'LIST CUSTOMER CONTACTS',
    controller: 'customerContactController.getAll',
    service: 'customerContactService.getCustomerContacts',
    operation: 'List customer contact persons with filters and pagination',
  }),
  verifyToken,
  validate(getCustomerContactsQuerySchema, 'query'),
  getAll
);

router.get(
  '/customer/:customerId',
  setApiContext({
    module: 'CUSTOMER_CONTACT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET CONTACTS BY CUSTOMER',
    controller: 'customerContactController.getByCustomerId',
    service: 'customerContactService.getCustomerContactsByCustomerId',
    operation: 'Fetch all contact persons for a customer',
  }),
  verifyToken,
  validate(customerIdParamSchema, 'params'),
  getByCustomerId
);

router.get(
  '/:id',
  setApiContext({
    module: 'CUSTOMER_CONTACT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET CUSTOMER CONTACT BY ID',
    controller: 'customerContactController.getById',
    service: 'customerContactService.getCustomerContactById',
    operation: 'Fetch single customer contact by ID',
  }),
  verifyToken,
  validate(customerContactIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'CUSTOMER_CONTACT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'CREATE CUSTOMER CONTACT',
    controller: 'customerContactController.create',
    service: 'customerContactService.createCustomerContact',
    operation: 'Create new contact person for a customer',
  }),
  verifyToken,
  validate(createCustomerContactSchema, 'body'),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'CUSTOMER_CONTACT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'UPDATE CUSTOMER CONTACT',
    controller: 'customerContactController.update',
    service: 'customerContactService.updateCustomerContact',
    operation: 'Update existing customer contact person',
  }),
  verifyToken,
  validate(customerContactIdParamSchema, 'params'),
  validate(updateCustomerContactSchema, 'body'),
  update
);

router.patch(
  '/:id/set-primary',
  setApiContext({
    module: 'CUSTOMER_CONTACT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'SET PRIMARY CUSTOMER CONTACT',
    controller: 'customerContactController.setPrimary',
    service: 'customerContactService.setPrimaryCustomerContact',
    operation: 'Set contact person as primary contact for customer',
  }),
  verifyToken,
  validate(customerContactIdParamSchema, 'params'),
  setPrimary
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'CUSTOMER_CONTACT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'UPDATE CUSTOMER CONTACT STATUS',
    controller: 'customerContactController.updateStatus',
    service: 'customerContactService.updateCustomerContactStatus',
    operation: 'Activate or deactivate customer contact person',
  }),
  verifyToken,
  validate(customerContactIdParamSchema, 'params'),
  validate(updateCustomerContactStatusSchema, 'body'),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'CUSTOMER_CONTACT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'DELETE CUSTOMER CONTACT',
    controller: 'customerContactController.remove',
    service: 'customerContactService.deleteCustomerContact',
    operation: 'Delete customer contact person',
  }),
  verifyToken,
  validate(customerContactIdParamSchema, 'params'),
  remove
);

export default router;

