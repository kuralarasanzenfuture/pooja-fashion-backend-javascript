import { Router } from 'express';
import {
  getVariantItems,
  getVariantItemById,
  getVariantItemsByVariantId,
  getVariantItemsByProductId,
  getVariantItemBySku,
  createVariantItem,
  updateVariantItem,
  updateStatus,
  deleteVariantItem,
  addPriceToItem,
  getItemPrices,
} from './productVariantItem.controller.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  createVariantItemSchema,
  updateVariantItemSchema,
  updateStatusSchema,
  variantItemIdParamSchema,
  productIdParamSchema,
  variantIdParamSchema,
  skuParamSchema,
  getVariantItemsQuerySchema,
} from './productVariantItem.validation.js';

const router = Router();

// GET /api/product-master/product-variant-items - List variant items with filters & pagination
router.get(
  '/',
  setApiContext({
    module: 'PRODUCT_VARIANT_ITEM',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'LIST VARIANT ITEMS',
    controller: 'productVariantItemController.getVariantItems',
    service: 'productVariantItemService.getVariantItems',
    operation: 'Fetch paginated list of product variant items',
  }),
  validate(getVariantItemsQuerySchema, 'query'),
  getVariantItems
);

// GET /api/product-master/product-variant-items/product/:productId - Get all items for a product
router.get(
  '/product/:productId',
  setApiContext({
    module: 'PRODUCT_VARIANT_ITEM',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'GET PRODUCT VARIANT ITEMS',
    controller: 'productVariantItemController.getVariantItemsByProductId',
    service: 'productVariantItemService.getVariantItemsByProductId',
    operation: 'Fetch variant items for product',
  }),
  validate(productIdParamSchema, 'params'),
  getVariantItemsByProductId
);

// GET /api/product-master/product-variant-items/variant/:variantId - Get items for a variant
router.get(
  '/variant/:variantId',
  setApiContext({
    module: 'PRODUCT_VARIANT_ITEM',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'GET VARIANT ITEMS BY VARIANT',
    controller: 'productVariantItemController.getVariantItemsByVariantId',
    service: 'productVariantItemService.getVariantItemsByVariantId',
    operation: 'Fetch items for specific variant',
  }),
  validate(variantIdParamSchema, 'params'),
  getVariantItemsByVariantId
);

// GET /api/product-master/product-variant-items/company/:companyId/sku/:sku - Get by company & SKU
router.get(
  '/company/:companyId/sku/:sku',
  setApiContext({
    module: 'PRODUCT_VARIANT_ITEM',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'GET VARIANT ITEM BY SKU',
    controller: 'productVariantItemController.getVariantItemBySku',
    service: 'productVariantItemService.getVariantItemBySku',
    operation: 'Fetch variant item by SKU',
  }),
  validate(skuParamSchema, 'params'),
  getVariantItemBySku
);

// GET /api/product-master/product-variant-items/:id - Get item by ID
router.get(
  '/:id',
  setApiContext({
    module: 'PRODUCT_VARIANT_ITEM',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'GET VARIANT ITEM BY ID',
    controller: 'productVariantItemController.getVariantItemById',
    service: 'productVariantItemService.getVariantItemById',
    operation: 'Fetch variant item details by ID',
  }),
  validate(variantItemIdParamSchema, 'params'),
  getVariantItemById
);

// POST /api/product-master/product-variant-items - Create new variant item
router.post(
  '/',
  setApiContext({
    module: 'PRODUCT_VARIANT_ITEM',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'CREATE VARIANT ITEM',
    controller: 'productVariantItemController.createVariantItem',
    service: 'productVariantItemService.createVariantItem',
    operation: 'Create a new product variant item',
  }),
  verifyToken,
  validate(createVariantItemSchema, 'body'),
  createVariantItem
);

// PUT /api/product-master/product-variant-items/:id - Update variant item
router.put(
  '/:id',
  setApiContext({
    module: 'PRODUCT_VARIANT_ITEM',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'UPDATE VARIANT ITEM',
    controller: 'productVariantItemController.updateVariantItem',
    service: 'productVariantItemService.updateVariantItem',
    operation: 'Update existing variant item',
  }),
  verifyToken,
  validate(variantItemIdParamSchema, 'params'),
  validate(updateVariantItemSchema, 'body'),
  updateVariantItem
);

// PATCH /api/product-master/product-variant-items/:id/status - Update active status
router.patch(
  '/:id/status',
  setApiContext({
    module: 'PRODUCT_VARIANT_ITEM',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'UPDATE VARIANT ITEM STATUS',
    controller: 'productVariantItemController.updateStatus',
    service: 'productVariantItemService.updateStatus',
    operation: 'Update variant item active status',
  }),
  verifyToken,
  validate(variantItemIdParamSchema, 'params'),
  validate(updateStatusSchema, 'body'),
  updateStatus
);

// GET /api/product-master/product-variant-items/:id/prices - Get prices for a variant item
router.get(
  '/:id/prices',
  setApiContext({
    module: 'PRODUCT_VARIANT_ITEM',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'GET VARIANT ITEM PRICES',
    controller: 'productVariantItemController.getItemPrices',
    service: 'productVariantItemService.getItemPrices',
    operation: 'Fetch price records for specific variant item',
  }),
  validate(variantItemIdParamSchema, 'params'),
  getItemPrices
);

// POST /api/product-master/product-variant-items/:id/prices - Assign/add price to a variant item
router.post(
  '/:id/prices',
  setApiContext({
    module: 'PRODUCT_VARIANT_ITEM',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'ADD VARIANT ITEM PRICE',
    controller: 'productVariantItemController.addPriceToItem',
    service: 'productVariantItemService.addPriceToItem',
    operation: 'Assign price to specific variant item',
  }),
  verifyToken,
  validate(variantItemIdParamSchema, 'params'),
  addPriceToItem
);

// DELETE /api/product-master/product-variant-items/:id - Delete variant item
router.delete(
  '/:id',
  setApiContext({
    module: 'PRODUCT_VARIANT_ITEM',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'DELETE VARIANT ITEM',
    controller: 'productVariantItemController.deleteVariantItem',
    service: 'productVariantItemService.deleteVariantItem',
    operation: 'Delete variant item by ID',
  }),
  verifyToken,
  validate(variantItemIdParamSchema, 'params'),
  deleteVariantItem
);

export default router;
