import { Router } from 'express';
import {
  getVariants,
  getVariantById,
  getFullVariantById,
  getVariantBySku,
  getVariantsByProductId,
  createVariant,
  updateVariant,
  updateStatus,
  setDefaultVariant,
  deleteVariant,
} from './productVariant.controller.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  createProductVariantSchema,
  updateProductVariantSchema,
  updateStatusSchema,
  variantIdParamSchema,
  productIdParamSchema,
  skuParamSchema,
  getProductVariantsQuerySchema,
} from './productVariant.validation.js';

const router = Router();

// GET /api/product-master/product-variants - List variants with pagination & filters
router.get('/', validate(getProductVariantsQuerySchema, 'query'), getVariants);

// GET /api/product-master/product-variants/product/:productId - Get all variants for a product
router.get('/product/:productId', validate(productIdParamSchema, 'params'), getVariantsByProductId);

// GET /api/product-master/product-variants/company/:companyId/sku/:sku - Get by company & SKU
router.get(
  '/company/:companyId/sku/:sku',
  validate(skuParamSchema, 'params'),
  getVariantBySku
);

// GET /api/product-master/product-variants/:id/full - Get full composite variant (SKUs, pricing, history, barcodes, images, taxes)
router.get('/:id/full', validate(variantIdParamSchema, 'params'), getFullVariantById);

// GET /api/product-master/product-variants/:id - Get variant by primary key ID
router.get('/:id', validate(variantIdParamSchema, 'params'), getVariantById);

// POST /api/product-master/product-variants - Create a new product variant (+ items, pricing, auto barcode)
router.post(
  '/',
  setApiContext({
    module: 'PRODUCT_VARIANT',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'CREATE VARIANT',
    controller: 'productVariantController.createVariant',
    service: 'productVariantService.createProductVariant',
    operation: 'Create variant with SKU items, pricing, and automatic backend barcode',
  }),
  verifyToken,
  validate(createProductVariantSchema, 'body'),
  createVariant
);

// PUT /api/product-master/product-variants/:id - Update product variant
router.put(
  '/:id',
  verifyToken,
  validate(variantIdParamSchema, 'params'),
  validate(updateProductVariantSchema, 'body'),
  updateVariant
);

// PATCH /api/product-master/product-variants/:id/status - Update variant active status
router.patch(
  '/:id/status',
  verifyToken,
  validate(variantIdParamSchema, 'params'),
  validate(updateStatusSchema, 'body'),
  updateStatus
);

// POST /api/product-master/product-variants/:id/set-default - Designate variant as default
router.post(
  '/:id/set-default',
  verifyToken,
  validate(variantIdParamSchema, 'params'),
  setDefaultVariant
);

// DELETE /api/product-master/product-variants/:id - Delete product variant
router.delete('/:id', verifyToken, validate(variantIdParamSchema, 'params'), deleteVariant);

export default router;
