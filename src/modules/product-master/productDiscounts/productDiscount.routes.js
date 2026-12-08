import { Router } from 'express';
import {
  createProductDiscount,
  getProductDiscounts,
  getAllUnpaginated,
  getStats,
  getProductDiscountById,
  getProductDiscountsByCompanyId,
  getProductDiscountsByProductId,
  getProductDiscountsByVariantId,
  getProductDiscountsByDiscountId,
  resolveDiscount,
  updateProductDiscount,
  updateProductDiscountStatus,
  setPrimaryProductDiscount,
  deleteProductDiscount,
  bulkAssignDiscount,
} from './productDiscount.controller.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  productDiscountIdParamSchema,
  productIdParamSchema,
  variantIdParamSchema,
  discountIdParamSchema,
  companyIdParamSchema,
  createProductDiscountSchema,
  updateProductDiscountSchema,
  updateProductDiscountStatusSchema,
  resolveDiscountQuerySchema,
  bulkAssignDiscountSchema,
  getProductDiscountsQuerySchema,
  getAllProductDiscountsQuerySchema,
  getProductDiscountStatsQuerySchema,
  scopedProductDiscountFilterQuerySchema,
} from './productDiscount.validation.js';

const router = Router();

// GET /api/product-discounts - List product discounts with filters, search & pagination
router.get(
  '/',
  setApiContext({
    module: 'PRODUCT_DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'GET ALL PRODUCT DISCOUNTS',
    controller: 'productDiscountController.getProductDiscounts',
    service: 'productDiscountService.getProductDiscounts',
    operation: 'Fetch product discount mappings with pagination & filters',
  }),
  verifyToken,
  validate(getProductDiscountsQuerySchema, 'query'),
  getProductDiscounts
);

// GET /api/product-discounts/all - List all product discounts without pagination
router.get(
  '/all',
  setApiContext({
    module: 'PRODUCT_DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'GET ALL PRODUCT DISCOUNTS (UNPAGINATED)',
    controller: 'productDiscountController.getAllUnpaginated',
    service: 'productDiscountService.getAllProductDiscounts',
    operation: 'Fetch all product discount mappings for company without pagination',
  }),
  verifyToken,
  validate(getAllProductDiscountsQuerySchema, 'query'),
  getAllUnpaginated
);

// GET /api/product-discounts/stats - Get product discount metrics & summary counts
router.get(
  '/stats',
  setApiContext({
    module: 'PRODUCT_DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'GET PRODUCT DISCOUNT STATS',
    controller: 'productDiscountController.getStats',
    service: 'productDiscountService.getProductDiscountStats',
    operation: 'Fetch product discount aggregate statistics for company',
  }),
  verifyToken,
  validate(getProductDiscountStatsQuerySchema, 'query'),
  getStats
);

// GET /api/product-discounts/resolve - Resolve effective discount for POS checkout (Variant first, fallback to product)
router.get(
  '/resolve',
  setApiContext({
    module: 'PRODUCT_DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'RESOLVE EFFECTIVE PRODUCT DISCOUNT',
    controller: 'productDiscountController.resolveDiscount',
    service: 'productDiscountService.resolveEffectiveDiscount',
    operation: 'Resolve effective checkout discount for product or variant',
  }),
  verifyToken,
  validate(resolveDiscountQuerySchema, 'query'),
  resolveDiscount
);

// POST /api/product-discounts/bulk-assign - Bulk assign a discount campaign across multiple products
router.post(
  '/bulk-assign',
  setApiContext({
    module: 'PRODUCT_DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'BULK ASSIGN PRODUCT DISCOUNT',
    controller: 'productDiscountController.bulkAssignDiscount',
    service: 'productDiscountService.bulkAssignDiscount',
    operation: 'Bulk assign discount campaign to multiple products',
  }),
  verifyToken,
  validate(bulkAssignDiscountSchema, 'body'),
  bulkAssignDiscount
);

// GET /api/product-discounts/company/:companyId - Get all product discount mappings for a company
router.get(
  '/company/:companyId',
  setApiContext({
    module: 'PRODUCT_DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'GET PRODUCT DISCOUNTS BY COMPANY',
    controller: 'productDiscountController.getProductDiscountsByCompanyId',
    service: 'productDiscountService.getProductDiscountsByCompanyId',
    operation: 'Fetch all product discount mappings for a specific company',
  }),
  verifyToken,
  validate(companyIdParamSchema, 'params'),
  validate(scopedProductDiscountFilterQuerySchema, 'query'),
  getProductDiscountsByCompanyId
);

// GET /api/product-discounts/product/:productId - Get all discounts for a product and its variants
router.get(
  '/product/:productId',
  setApiContext({
    module: 'PRODUCT_DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'GET PRODUCT DISCOUNTS BY PRODUCT',
    controller: 'productDiscountController.getProductDiscountsByProductId',
    service: 'productDiscountService.getProductDiscountsByProductId',
    operation: 'Fetch all discount mappings for a product and its variants',
  }),
  verifyToken,
  validate(productIdParamSchema, 'params'),
  validate(scopedProductDiscountFilterQuerySchema, 'query'),
  getProductDiscountsByProductId
);

// GET /api/product-discounts/variant/:variantId - Get all discounts for a specific variant
router.get(
  '/variant/:variantId',
  setApiContext({
    module: 'PRODUCT_DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'GET PRODUCT DISCOUNTS BY VARIANT',
    controller: 'productDiscountController.getProductDiscountsByVariantId',
    service: 'productDiscountService.getProductDiscountsByVariantId',
    operation: 'Fetch all discount mappings assigned to a product variant',
  }),
  verifyToken,
  validate(variantIdParamSchema, 'params'),
  validate(scopedProductDiscountFilterQuerySchema, 'query'),
  getProductDiscountsByVariantId
);

// GET /api/product-discounts/discount/:discountId - Get all product mappings for a discount campaign
router.get(
  '/discount/:discountId',
  setApiContext({
    module: 'PRODUCT_DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'GET PRODUCT DISCOUNTS BY CAMPAIGN',
    controller: 'productDiscountController.getProductDiscountsByDiscountId',
    service: 'productDiscountService.getProductDiscountsByDiscountId',
    operation: 'Fetch all products mapped to a discount campaign',
  }),
  verifyToken,
  validate(discountIdParamSchema, 'params'),
  validate(scopedProductDiscountFilterQuerySchema, 'query'),
  getProductDiscountsByDiscountId
);

// GET /api/product-discounts/:id - Get product discount mapping by ID
router.get(
  '/:id',
  setApiContext({
    module: 'PRODUCT_DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'GET PRODUCT DISCOUNT BY ID',
    controller: 'productDiscountController.getProductDiscountById',
    service: 'productDiscountService.getProductDiscountById',
    operation: 'Fetch product discount mapping by ID',
  }),
  verifyToken,
  validate(productDiscountIdParamSchema, 'params'),
  getProductDiscountById
);

// POST /api/product-discounts - Create new product discount mapping
router.post(
  '/',
  setApiContext({
    module: 'PRODUCT_DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'CREATE PRODUCT DISCOUNT',
    controller: 'productDiscountController.createProductDiscount',
    service: 'productDiscountService.createProductDiscount',
    operation: 'Create a new product discount mapping',
  }),
  verifyToken,
  validate(createProductDiscountSchema, 'body'),
  createProductDiscount
);

// PUT /api/product-discounts/:id - Update product discount mapping
router.put(
  '/:id',
  setApiContext({
    module: 'PRODUCT_DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'UPDATE PRODUCT DISCOUNT',
    controller: 'productDiscountController.updateProductDiscount',
    service: 'productDiscountService.updateProductDiscount',
    operation: 'Update existing product discount mapping',
  }),
  verifyToken,
  validate(productDiscountIdParamSchema, 'params'),
  validate(updateProductDiscountSchema, 'body'),
  updateProductDiscount
);

// PATCH /api/product-discounts/:id/status - Toggle active status
router.patch(
  '/:id/status',
  setApiContext({
    module: 'PRODUCT_DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'UPDATE PRODUCT DISCOUNT STATUS',
    controller: 'productDiscountController.updateProductDiscountStatus',
    service: 'productDiscountService.updateProductDiscountStatus',
    operation: 'Toggle product discount mapping active status',
  }),
  verifyToken,
  validate(productDiscountIdParamSchema, 'params'),
  validate(updateProductDiscountStatusSchema, 'body'),
  updateProductDiscountStatus
);

// POST /api/product-discounts/:id/set-primary - Set as primary discount for product or variant
router.post(
  '/:id/set-primary',
  setApiContext({
    module: 'PRODUCT_DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'SET PRIMARY PRODUCT DISCOUNT',
    controller: 'productDiscountController.setPrimaryProductDiscount',
    service: 'productDiscountService.setPrimaryProductDiscount',
    operation: 'Set product discount mapping as primary',
  }),
  verifyToken,
  validate(productDiscountIdParamSchema, 'params'),
  setPrimaryProductDiscount
);

// DELETE /api/product-discounts/:id - Delete product discount mapping
router.delete(
  '/:id',
  setApiContext({
    module: 'PRODUCT_DISCOUNT',
    category: 'PRICING & DISCOUNTS',
    subcategory: 'DELETE PRODUCT DISCOUNT',
    controller: 'productDiscountController.deleteProductDiscount',
    service: 'productDiscountService.deleteProductDiscount',
    operation: 'Delete product discount mapping',
  }),
  verifyToken,
  validate(productDiscountIdParamSchema, 'params'),
  deleteProductDiscount
);

export default router;
