import { Router } from 'express';
import {
  getAll,
  getStats,
  getByCustomerId,
  getById,
  getAllocations,
  create,
  postReceipt,
  cancelReceipt,
  remove,
} from './customerReceipt.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { customerIdParamSchema } from '../shared/customerManagement.validation.js';
import {
  customerReceiptIdParamSchema,
  createCustomerReceiptSchema,
  postCustomerReceiptSchema,
  cancelCustomerReceiptSchema,
  getCustomerReceiptsQuerySchema,
  getCustomerReceiptStatsQuerySchema,
} from './customerReceipt.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'CUSTOMER_RECEIPT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'LIST CUSTOMER RECEIPTS',
    controller: 'customerReceiptController.getAll',
    service: 'customerReceiptService.getCustomerReceipts',
    operation: 'List customer payment receipts with filters and pagination',
  }),
  verifyToken,
  validate(getCustomerReceiptsQuerySchema, 'query'),
  getAll
);

router.get(
  '/stats',
  setApiContext({
    module: 'CUSTOMER_RECEIPT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET CUSTOMER RECEIPT STATS',
    controller: 'customerReceiptController.getStats',
    service: 'customerReceiptService.getCustomerReceiptStats',
    operation: 'Fetch aggregate customer receipt statistics',
  }),
  verifyToken,
  validate(getCustomerReceiptStatsQuerySchema, 'query'),
  getStats
);

router.get(
  '/customer/:customerId',
  setApiContext({
    module: 'CUSTOMER_RECEIPT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET RECEIPTS BY CUSTOMER',
    controller: 'customerReceiptController.getByCustomerId',
    service: 'customerReceiptService.getCustomerReceiptsByCustomerId',
    operation: 'Fetch payment receipts collected from a customer',
  }),
  verifyToken,
  validate(customerIdParamSchema, 'params'),
  getByCustomerId
);

router.get(
  '/:id/allocations',
  setApiContext({
    module: 'CUSTOMER_RECEIPT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET RECEIPT ALLOCATIONS',
    controller: 'customerReceiptController.getAllocations',
    service: 'customerReceiptAllocationService.getAllocationsByReceiptId',
    operation: 'Fetch invoice allocations linked to a receipt',
  }),
  verifyToken,
  validate(customerReceiptIdParamSchema, 'params'),
  getAllocations
);

router.get(
  '/:id',
  setApiContext({
    module: 'CUSTOMER_RECEIPT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET CUSTOMER RECEIPT BY ID',
    controller: 'customerReceiptController.getById',
    service: 'customerReceiptService.getCustomerReceiptById',
    operation: 'Fetch customer receipt details and allocations by ID',
  }),
  verifyToken,
  validate(customerReceiptIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'CUSTOMER_RECEIPT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'CREATE CUSTOMER RECEIPT',
    controller: 'customerReceiptController.create',
    service: 'customerReceiptService.createCustomerReceipt',
    operation: 'Collect customer payment and post credit ledger + optional allocations',
  }),
  verifyToken,
  validate(createCustomerReceiptSchema, 'body'),
  create
);

router.post(
  '/:id/post',
  setApiContext({
    module: 'CUSTOMER_RECEIPT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'POST CUSTOMER RECEIPT',
    controller: 'customerReceiptController.postReceipt',
    service: 'customerReceiptService.postCustomerReceipt',
    operation: 'Post a draft customer receipt into the customer ledger',
  }),
  verifyToken,
  validate(customerReceiptIdParamSchema, 'params'),
  validate(postCustomerReceiptSchema, 'body'),
  postReceipt
);

router.post(
  '/:id/cancel',
  setApiContext({
    module: 'CUSTOMER_RECEIPT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'CANCEL CUSTOMER RECEIPT',
    controller: 'customerReceiptController.cancelReceipt',
    service: 'customerReceiptService.cancelCustomerReceipt',
    operation: 'Cancel receipt and create offsetting reversal ledger entry',
  }),
  verifyToken,
  validate(customerReceiptIdParamSchema, 'params'),
  validate(cancelCustomerReceiptSchema, 'body'),
  cancelReceipt
);

router.delete(
  '/:id',
  setApiContext({
    module: 'CUSTOMER_RECEIPT',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'DELETE DRAFT CUSTOMER RECEIPT',
    controller: 'customerReceiptController.remove',
    service: 'customerReceiptService.deleteCustomerReceipt',
    operation: 'Delete draft customer receipt',
  }),
  verifyToken,
  validate(customerReceiptIdParamSchema, 'params'),
  remove
);

export default router;

