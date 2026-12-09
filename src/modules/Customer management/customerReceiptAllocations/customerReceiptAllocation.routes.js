import { Router } from 'express';
import {
  getAll,
  getByReceiptId,
  getBySalesId,
  getById,
  create,
  bulkAllocate,
  remove,
} from './customerReceiptAllocation.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  allocationIdParamSchema,
  receiptIdParamSchema,
  salesIdParamSchema,
  createAllocationSchema,
  bulkAllocateReceiptSchema,
  getAllocationsQuerySchema,
} from './customerReceiptAllocation.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'CUSTOMER_RECEIPT_ALLOCATION',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'LIST RECEIPT ALLOCATIONS',
    controller: 'customerReceiptAllocationController.getAll',
    service: 'customerReceiptAllocationService.getAllocations',
    operation: 'List customer receipt allocations with pagination',
  }),
  verifyToken,
  validate(getAllocationsQuerySchema, 'query'),
  getAll
);

router.get(
  '/receipt/:receiptId',
  setApiContext({
    module: 'CUSTOMER_RECEIPT_ALLOCATION',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET ALLOCATIONS BY RECEIPT',
    controller: 'customerReceiptAllocationController.getByReceiptId',
    service: 'customerReceiptAllocationService.getAllocationsByReceiptId',
    operation: 'Fetch invoice allocations for a receipt',
  }),
  verifyToken,
  validate(receiptIdParamSchema, 'params'),
  getByReceiptId
);

router.get(
  '/sales/:salesId',
  setApiContext({
    module: 'CUSTOMER_RECEIPT_ALLOCATION',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET ALLOCATIONS BY SALES INVOICE',
    controller: 'customerReceiptAllocationController.getBySalesId',
    service: 'customerReceiptAllocationService.getAllocationsBySalesId',
    operation: 'Fetch receipt allocations linked to a sales invoice',
  }),
  verifyToken,
  validate(salesIdParamSchema, 'params'),
  getBySalesId
);

router.post(
  '/bulk',
  setApiContext({
    module: 'CUSTOMER_RECEIPT_ALLOCATION',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'BULK ALLOCATE RECEIPT',
    controller: 'customerReceiptAllocationController.bulkAllocate',
    service: 'customerReceiptAllocationService.allocateReceipt',
    operation: 'Allocate a posted receipt across multiple invoices atomically',
  }),
  verifyToken,
  validate(bulkAllocateReceiptSchema, 'body'),
  bulkAllocate
);

router.get(
  '/:id',
  setApiContext({
    module: 'CUSTOMER_RECEIPT_ALLOCATION',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'GET ALLOCATION BY ID',
    controller: 'customerReceiptAllocationController.getById',
    service: 'customerReceiptAllocationService.getAllocationById',
    operation: 'Fetch receipt allocation details by ID',
  }),
  verifyToken,
  validate(allocationIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'CUSTOMER_RECEIPT_ALLOCATION',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'CREATE RECEIPT ALLOCATION',
    controller: 'customerReceiptAllocationController.create',
    service: 'customerReceiptAllocationService.allocateReceipt',
    operation: 'Allocate receipt amount to a sales invoice with row locking',
  }),
  verifyToken,
  validate(createAllocationSchema, 'body'),
  create
);

router.delete(
  '/:id',
  setApiContext({
    module: 'CUSTOMER_RECEIPT_ALLOCATION',
    category: 'CUSTOMER MANAGEMENT',
    subcategory: 'DELETE RECEIPT ALLOCATION',
    controller: 'customerReceiptAllocationController.remove',
    service: 'customerReceiptAllocationService.deleteAllocation',
    operation: 'Remove receipt-to-invoice allocation',
  }),
  verifyToken,
  validate(allocationIdParamSchema, 'params'),
  remove
);

export default router;

