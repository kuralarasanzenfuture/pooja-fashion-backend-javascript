import { Router } from 'express';
import {
  getAll,
  getAllUnpaginated,
  getStats,
  getById,
  getByCode,
  getByCompanyId,
  create,
  update,
  updateStatus,
  deleteDiscount,
  seedDefaults,
  calculateDiscount,
  checkDiscountName,
  checkDiscountCode,
} from './discount.controller.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  discountIdParamSchema,
  companyIdParamSchema,
  discountCodeParamSchema,
  createDiscountSchema,
  updateDiscountSchema,
  updateDiscountStatusSchema,
  calculateDiscountSchema,
  getDiscountsQuerySchema,
  getAllDiscountsQuerySchema,
  getDiscountStatsQuerySchema,
  checkDiscountNameQuerySchema,
  checkDiscountCodeQuerySchema,
  seedDefaultDiscountsSchema,
} from './discount.validation.js';

const router = Router();

// GET /api/discounts or /api/product-master/discounts - List discounts with filters & pagination
router.get(
  '/',
  setApiContext({
    module: 'DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'GET ALL DISCOUNTS',
    controller: 'discountController.getAll',
    service: 'discountService.getDiscounts',
    operation: 'Fetch discounts with pagination & filters',
  }),
  verifyToken,
  validate(getDiscountsQuerySchema, 'query'),
  getAll
);

// GET /api/discounts/all - List all discounts without pagination (for dropdowns / POS selectors)
router.get(
  '/all',
  setApiContext({
    module: 'DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'GET ALL DISCOUNTS (UNPAGINATED)',
    controller: 'discountController.getAllUnpaginated',
    service: 'discountService.getAllDiscounts',
    operation: 'Fetch all discounts for company without pagination',
  }),
  verifyToken,
  validate(getAllDiscountsQuerySchema, 'query'),
  getAllUnpaginated
);

// GET /api/discounts/stats - Discount metrics & campaign summary counts for user company
router.get(
  '/stats',
  setApiContext({
    module: 'DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'GET DISCOUNT STATS',
    controller: 'discountController.getStats',
    service: 'discountService.getDiscountStats',
    operation: 'Fetch discount statistics and campaign counts for company',
  }),
  verifyToken,
  validate(getDiscountStatsQuerySchema, 'query'),
  getStats
);

// GET /api/discounts/check-name - Check if discount name already exists in company scope
router.get(
  '/check-name',
  setApiContext({
    module: 'DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'CHECK DISCOUNT NAME',
    controller: 'discountController.checkDiscountName',
    service: 'discountService.checkDiscountNameExists',
    operation: 'Check if discount name already exists in company scope',
  }),
  verifyToken,
  validate(checkDiscountNameQuerySchema, 'query'),
  checkDiscountName
);

// GET /api/discounts/check-code - Check if discount code already exists in company scope
router.get(
  '/check-code',
  setApiContext({
    module: 'DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'CHECK DISCOUNT CODE',
    controller: 'discountController.checkDiscountCode',
    service: 'discountService.checkDiscountCodeExists',
    operation: 'Check if discount code already exists in company scope',
  }),
  verifyToken,
  validate(checkDiscountCodeQuerySchema, 'query'),
  checkDiscountCode
);

// POST /api/discounts/seed-defaults - Seed standard retail promotional discounts
router.post(
  '/seed-defaults',
  setApiContext({
    module: 'DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'SEED DEFAULT DISCOUNTS',
    controller: 'discountController.seedDefaults',
    service: 'discountService.seedStandardDiscounts',
    operation: 'Seed standard apparel promotional discounts for company',
  }),
  verifyToken,
  validate(seedDefaultDiscountsSchema, 'body'),
  seedDefaults
);

// POST /api/discounts/company/:companyId/seed-defaults - Seed standard promotional discounts by param
router.post(
  '/company/:companyId/seed-defaults',
  setApiContext({
    module: 'DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'SEED DEFAULT DISCOUNTS BY COMPANY',
    controller: 'discountController.seedDefaults',
    service: 'discountService.seedStandardDiscounts',
    operation: 'Seed standard apparel promotional discounts for specified company',
  }),
  verifyToken,
  validate(companyIdParamSchema, 'params'),
  seedDefaults
);

// POST /api/discounts/seed/:companyId - Seed standard apparel promotional discounts
router.post(
  '/seed/:companyId',
  setApiContext({
    module: 'DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'SEED DEFAULT DISCOUNTS BY COMPANY',
    controller: 'discountController.seedDefaults',
    service: 'discountService.seedStandardDiscounts',
    operation: 'Seed standard apparel promotional discounts for specified company',
  }),
  verifyToken,
  validate(companyIdParamSchema, 'params'),
  seedDefaults
);

// POST /api/discounts/calculate - Calculate discount deduction & savings percentage (single or stacked)
router.post(
  '/calculate',
  setApiContext({
    module: 'DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'CALCULATE DISCOUNT',
    controller: 'discountController.calculateDiscount',
    service: 'discountService.calculateDiscount',
    operation: 'Calculate discount deduction, caps, stacking, and savings for checkout',
  }),
  verifyToken,
  validate(calculateDiscountSchema, 'body'),
  calculateDiscount
);

// GET /api/discounts/company/:companyId - List all discounts for a specific company
router.get(
  '/company/:companyId',
  setApiContext({
    module: 'DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'GET COMPANY DISCOUNTS',
    controller: 'discountController.getByCompanyId',
    service: 'discountService.getDiscountsByCompanyId',
    operation: 'Fetch all discounts belonging to company ID',
  }),
  verifyToken,
  validate(companyIdParamSchema, 'params'),
  getByCompanyId
);

// GET /api/discounts/code/:companyId/:discountCode - Get discount by company and code
router.get(
  '/code/:companyId/:discountCode',
  setApiContext({
    module: 'DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'GET DISCOUNT BY CODE',
    controller: 'discountController.getByCode',
    service: 'discountService.getDiscountByCode',
    operation: 'Fetch single discount by company ID and discount code',
  }),
  verifyToken,
  validate(discountCodeParamSchema, 'params'),
  getByCode
);

// GET /api/discounts/code/:discountCode - Get discount by code in user company scope
router.get(
  '/code/:discountCode',
  setApiContext({
    module: 'DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'GET DISCOUNT BY CODE IN SCOPE',
    controller: 'discountController.getByCode',
    service: 'discountService.getDiscountByCode',
    operation: 'Fetch single discount by code in authenticated user company scope',
  }),
  verifyToken,
  validate(discountCodeParamSchema, 'params'),
  getByCode
);

// GET /api/discounts/:id - Get discount by ID
router.get(
  '/:id',
  setApiContext({
    module: 'DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'GET DISCOUNT BY ID',
    controller: 'discountController.getById',
    service: 'discountService.getDiscountById',
    operation: 'Fetch single discount details by ID',
  }),
  verifyToken,
  validate(discountIdParamSchema, 'params'),
  getById
);

// POST /api/discounts - Create new discount
router.post(
  '/',
  setApiContext({
    module: 'DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'CREATE DISCOUNT',
    controller: 'discountController.create',
    service: 'discountService.createDiscount',
    operation: 'Create a new discount campaign',
  }),
  verifyToken,
  validate(createDiscountSchema, 'body'),
  create
);

// PUT /api/discounts/:id - Update discount
router.put(
  '/:id',
  setApiContext({
    module: 'DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'UPDATE DISCOUNT',
    controller: 'discountController.update',
    service: 'discountService.updateDiscount',
    operation: 'Update existing discount details',
  }),
  verifyToken,
  validate(discountIdParamSchema, 'params'),
  validate(updateDiscountSchema, 'body'),
  update
);

// PATCH /api/discounts/:id/status - Toggle active status
router.patch(
  '/:id/status',
  setApiContext({
    module: 'DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'UPDATE DISCOUNT STATUS',
    controller: 'discountController.updateStatus',
    service: 'discountService.updateDiscountStatus',
    operation: 'Toggle or update discount active status',
  }),
  verifyToken,
  validate(discountIdParamSchema, 'params'),
  validate(updateDiscountStatusSchema, 'body'),
  updateStatus
);

// DELETE /api/discounts/:id - Delete discount
router.delete(
  '/:id',
  setApiContext({
    module: 'DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'DELETE DISCOUNT',
    controller: 'discountController.deleteDiscount',
    service: 'discountService.deleteDiscount',
    operation: 'Delete discount by ID',
  }),
  verifyToken,
  validate(discountIdParamSchema, 'params'),
  deleteDiscount
);

export default router;
