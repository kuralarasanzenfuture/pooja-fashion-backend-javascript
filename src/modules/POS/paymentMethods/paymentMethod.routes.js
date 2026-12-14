import { Router } from 'express';
import {
  getAll,
  getAllUnpaginated,
  getById,
  create,
  seedDefaults,
  update,
  updateStatus,
  remove,
} from './paymentMethod.controller.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  paymentMethodIdParamSchema,
  createPaymentMethodSchema,
  seedDefaultPaymentMethodsSchema,
  updatePaymentMethodSchema,
  updatePaymentMethodStatusSchema,
  getPaymentMethodsQuerySchema,
} from './paymentMethod.validation.js';

const router = Router();

router.get(
  '/',
  setApiContext({
    module: 'PAYMENT_METHOD',
    category: 'POS',
    subcategory: 'LIST PAYMENT METHODS',
    controller: 'paymentMethodController.getAll',
    service: 'paymentMethodService.getPaymentMethods',
    operation: 'List configured POS & billing tender payment methods',
  }),
  verifyToken,
  validate(getPaymentMethodsQuerySchema, 'query'),
  getAll
);

router.get(
  '/all',
  setApiContext({
    module: 'PAYMENT_METHOD',
    category: 'POS',
    subcategory: 'GET ALL PAYMENT METHODS',
    controller: 'paymentMethodController.getAllUnpaginated',
    service: 'paymentMethodService.getAllPaymentMethods',
    operation: 'Fetch all payment methods without pagination',
  }),
  verifyToken,
  validate(getPaymentMethodsQuerySchema, 'query'),
  getAllUnpaginated
);

router.get(
  '/:id',
  setApiContext({
    module: 'PAYMENT_METHOD',
    category: 'POS',
    subcategory: 'GET PAYMENT METHOD',
    controller: 'paymentMethodController.getById',
    service: 'paymentMethodService.getPaymentMethodById',
    operation: 'Fetch payment method details by ID',
  }),
  verifyToken,
  validate(paymentMethodIdParamSchema, 'params'),
  getById
);

router.post(
  '/seed-defaults',
  setApiContext({
    module: 'PAYMENT_METHOD',
    category: 'POS',
    subcategory: 'SEED DEFAULT PAYMENT METHODS',
    controller: 'paymentMethodController.seedDefaults',
    service: 'paymentMethodService.seedDefaultPaymentMethods',
    operation: 'Seed CASH, UPI, CARD, BANK, and CREDIT payment methods',
  }),
  verifyToken,
  validate(seedDefaultPaymentMethodsSchema),
  seedDefaults
);

router.post(
  '/',
  setApiContext({
    module: 'PAYMENT_METHOD',
    category: 'POS',
    subcategory: 'CREATE PAYMENT METHOD',
    controller: 'paymentMethodController.create',
    service: 'paymentMethodService.createPaymentMethod',
    operation: 'Create a tender payment method',
  }),
  verifyToken,
  validate(createPaymentMethodSchema),
  create
);

router.put(
  '/:id',
  setApiContext({
    module: 'PAYMENT_METHOD',
    category: 'POS',
    subcategory: 'UPDATE PAYMENT METHOD',
    controller: 'paymentMethodController.update',
    service: 'paymentMethodService.updatePaymentMethod',
    operation: 'Update payment method configuration',
  }),
  verifyToken,
  validate(paymentMethodIdParamSchema, 'params'),
  validate(updatePaymentMethodSchema),
  update
);

router.patch(
  '/:id/status',
  setApiContext({
    module: 'PAYMENT_METHOD',
    category: 'POS',
    subcategory: 'UPDATE PAYMENT METHOD STATUS',
    controller: 'paymentMethodController.updateStatus',
    service: 'paymentMethodService.updatePaymentMethodStatus',
    operation: 'Activate or deactivate a payment method',
  }),
  verifyToken,
  validate(paymentMethodIdParamSchema, 'params'),
  validate(updatePaymentMethodStatusSchema),
  updateStatus
);

router.delete(
  '/:id',
  setApiContext({
    module: 'PAYMENT_METHOD',
    category: 'POS',
    subcategory: 'DELETE PAYMENT METHOD',
    controller: 'paymentMethodController.remove',
    service: 'paymentMethodService.deletePaymentMethod',
    operation: 'Delete unreferenced payment method',
  }),
  verifyToken,
  validate(paymentMethodIdParamSchema, 'params'),
  remove
);

export default router;
