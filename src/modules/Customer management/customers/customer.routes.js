import { Router } from 'express';
import {
  getAll,
  getAllUnpaginated,
  getByCompanyId,
  getStats,
  getOutstandingReport,
  checkCode,
  getByCode,
  getById,
  getSummaryById,
  create,
  update,
  updateStatus,
  remove,
} from './customer.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { companyIdParamSchema } from '../shared/customerManagement.validation.js';
import {
  customerIdParamSchema,
  customerCodeParamSchema,
  createCustomerSchema,
  updateCustomerSchema,
  updateCustomerStatusSchema,
  getCustomersQuerySchema,
  getAllCustomersQuerySchema,
  getCustomerStatsQuerySchema,
  checkCustomerCodeQuerySchema,
} from './customer.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'CUSTOMER',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'LIST CUSTOMERS',
    controller: 'customerController.getAll',
    service: 'customerService.getCustomers',
    operation: 'List customers with search, filters, pagination, and real-time balance',
  }),
  verifyToken,
  validate(getCustomersQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'CUSTOMER',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET ALL CUSTOMERS',
    controller: 'customerController.getAllUnpaginated',
    service: 'customerService.getAllCustomers',
    operation: 'Fetch all customers without pagination',
  }),
  verifyToken,
  validate(getAllCustomersQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/stats',
  setApiContext({
    module: 'CUSTOMER',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET CUSTOMER STATS',
    controller: 'customerController.getStats',
    service: 'customerService.getCustomerStats',
    operation: 'Fetch customer aggregate statistics and outstanding totals',
  }),
  verifyToken,
  validate(getCustomerStatsQuerySchema, 'query'),
  getStats
);

router.get(
  '/outstanding',
  setApiContext({
    module: 'CUSTOMER',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'CUSTOMER OUTSTANDING REPORT',
    controller: 'customerController.getOutstandingReport',
    service: 'customerService.getCustomerOutstandingReport',
    operation: 'Fetch real-time customer outstanding balance report',
  }),
  verifyToken,
  getOutstandingReport
);

router.get(
  '/check-code',
  setApiContext({
    module: 'CUSTOMER',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'CHECK CUSTOMER CODE',
    controller: 'customerController.checkCode',
    service: 'customerService.checkCustomerCode',
    operation: 'Check availability of customer code',
  }),
  verifyToken,
  validate(checkCustomerCodeQuerySchema, 'query'),
  checkCode
);

router.get(
  '/company/:companyId',
  setApiContext({
    module: 'CUSTOMER',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET CUSTOMERS BY COMPANY',
    controller: 'customerController.getByCompanyId',
    service: 'customerService.getCustomersByCompanyId',
    operation: 'Fetch all customers belonging to a company',
  }),
  verifyToken,
  validate(companyIdParamSchema, 'params'),
  getByCompanyId
);

router.get(
  '/code/:customerCode',
  setApiContext({
    module: 'CUSTOMER',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET CUSTOMER BY CODE',
    controller: 'customerController.getByCode',
    service: 'customerService.getCustomerByCode',
    operation: 'Fetch customer details by customer code',
  }),
  verifyToken,
  validate(customerCodeParamSchema, 'params'),
  getByCode
);

router.get(
  '/:id/summary',
  setApiContext({
    module: 'CUSTOMER',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET CUSTOMER SUMMARY',
    controller: 'customerController.getSummaryById',
    service: 'customerService.getCustomerSummaryById',
    operation: 'Fetch customer with addresses, contacts, documents, and balance',
  }),
  verifyToken,
  validate(customerIdParamSchema, 'params'),
  getSummaryById
);

router.get(
  '/:id',
  setApiContext({
    module: 'CUSTOMER',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET CUSTOMER BY ID',
    controller: 'customerController.getById',
    service: 'customerService.getCustomerById',
    operation: 'Fetch single customer details by ID',
  }),
  verifyToken,
  validate(customerIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'CUSTOMER',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'CREATE CUSTOMER',
    controller: 'customerController.create',
    service: 'customerService.createCustomer',
    operation: 'Create new customer with optional inline addresses and contacts',
  }),
  verifyToken,
  validate(createCustomerSchema, 'body'),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'CUSTOMER',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'UPDATE CUSTOMER',
    controller: 'customerController.update',
    service: 'customerService.updateCustomer',
    operation: 'Update existing customer',
  }),
  verifyToken,
  validate(customerIdParamSchema, 'params'),
  validate(updateCustomerSchema, 'body'),
  update
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'CUSTOMER',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'UPDATE CUSTOMER STATUS',
    controller: 'customerController.updateStatus',
    service: 'customerService.updateCustomerStatus',
    operation: 'Update customer status (active, inactive, blocked)',
  }),
  verifyToken,
  validate(customerIdParamSchema, 'params'),
  validate(updateCustomerStatusSchema, 'body'),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'CUSTOMER',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'DELETE CUSTOMER',
    controller: 'customerController.remove',
    service: 'customerService.deleteCustomer',
    operation: 'Delete customer record',
  }),
  verifyToken,
  validate(customerIdParamSchema, 'params'),
  remove
);

export default router;

