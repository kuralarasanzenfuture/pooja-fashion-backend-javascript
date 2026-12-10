import { Router } from 'express';
import {
  getAll,
  getStats,
  getBySupplier,
  getById,
  create,
  update,
  send,
  approve,
  cancel,
  remove,
} from './purchaseOrder.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { supplierIdParamSchema } from '../shared/purchaseManagement.validation.js';
import {
  purchaseOrderIdParamSchema,
  createPurchaseOrderSchema,
  updatePurchaseOrderSchema,
  getPurchaseOrdersQuerySchema,
  getPurchaseOrderStatsQuerySchema,
} from './purchaseOrder.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'PURCHASE_ORDER',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'LIST PURCHASE ORDERS',
    controller: 'purchaseOrderController.getAll',
    service: 'purchaseOrderService.getPurchaseOrders',
    operation: 'List supplier purchase orders with filters and pagination',
  }),
  verifyToken,
  validate(getPurchaseOrdersQuerySchema, 'query'),
  getAll
);

router.get(
  '/stats',
  setApiContext({
    module: 'PURCHASE_ORDER',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET PURCHASE ORDER STATS',
    controller: 'purchaseOrderController.getStats',
    service: 'purchaseOrderService.getPurchaseOrderStats',
    operation: 'Fetch purchase order aggregate statistics',
  }),
  verifyToken,
  validate(getPurchaseOrderStatsQuerySchema, 'query'),
  getStats
);

router.get(
  '/supplier/:supplierId',
  setApiContext({
    module: 'PURCHASE_ORDER',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET PURCHASE ORDERS BY SUPPLIER',
    controller: 'purchaseOrderController.getBySupplier',
    service: 'purchaseOrderService.getPurchaseOrdersBySupplier',
    operation: 'Fetch purchase orders raised for a supplier',
  }),
  verifyToken,
  validate(supplierIdParamSchema, 'params'),
  getBySupplier
);

router.get(
  '/:id',
  setApiContext({
    module: 'PURCHASE_ORDER',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'GET PURCHASE ORDER BY ID',
    controller: 'purchaseOrderController.getById',
    service: 'purchaseOrderService.getPurchaseOrderById',
    operation: 'Fetch purchase order with line items',
  }),
  verifyToken,
  validate(purchaseOrderIdParamSchema, 'params'),
  getById
);

router.post(
  '/',
  setApiContext({
    module: 'PURCHASE_ORDER',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'CREATE PURCHASE ORDER',
    controller: 'purchaseOrderController.create',
    service: 'purchaseOrderService.createPurchaseOrder',
    operation: 'Create supplier purchase order with item totals and tax calculations',
  }),
  verifyToken,
  validate(createPurchaseOrderSchema, 'body'),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'PURCHASE_ORDER',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'UPDATE PURCHASE ORDER',
    controller: 'purchaseOrderController.update',
    service: 'purchaseOrderService.updatePurchaseOrder',
    operation: 'Update draft purchase order and items',
  }),
  verifyToken,
  validate(purchaseOrderIdParamSchema, 'params'),
  validate(updatePurchaseOrderSchema, 'body'),
  update
);

router.post(
  '/:id/send',
  setApiContext({
    module: 'PURCHASE_ORDER',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'SEND PURCHASE ORDER',
    controller: 'purchaseOrderController.send',
    service: 'purchaseOrderService.sendPurchaseOrder',
    operation: 'Transition draft purchase order to sent',
  }),
  verifyToken,
  validate(purchaseOrderIdParamSchema, 'params'),
  send
);

router.post(
  '/:id/approve',
  setApiContext({
    module: 'PURCHASE_ORDER',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'APPROVE PURCHASE ORDER',
    controller: 'purchaseOrderController.approve',
    service: 'purchaseOrderService.approvePurchaseOrder',
    operation: 'Approve purchase order for receiving/billing',
  }),
  verifyToken,
  validate(purchaseOrderIdParamSchema, 'params'),
  approve
);

router.post(
  '/:id/cancel',
  setApiContext({
    module: 'PURCHASE_ORDER',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'CANCEL PURCHASE ORDER',
    controller: 'purchaseOrderController.cancel',
    service: 'purchaseOrderService.cancelPurchaseOrder',
    operation: 'Cancel unreceived purchase order',
  }),
  verifyToken,
  validate(purchaseOrderIdParamSchema, 'params'),
  cancel
);

router.delete(
  '/:id',
  setApiContext({
    module: 'PURCHASE_ORDER',
    category: 'PURCHASE MANAGEMENT',
    subcategory: 'DELETE PURCHASE ORDER',
    controller: 'purchaseOrderController.remove',
    service: 'purchaseOrderService.deletePurchaseOrder',
    operation: 'Delete unlinked draft purchase order',
  }),
  verifyToken,
  validate(purchaseOrderIdParamSchema, 'params'),
  remove
);

export default router;
