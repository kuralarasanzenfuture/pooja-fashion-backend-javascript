import { Router } from 'express';
import {
  getProducts,
  getAllProducts,
  checkProductCode,
  getProductById,
  getFullProduct,
  getProductByCode,
  createProduct,
  updateProduct,
  updateStatus,
  deleteProduct,
  getVariants,
  addVariant,
  getVariantItems,
  getAllVariantItems,
  addVariantItem,
  updateVariantItem,
  deleteVariantItem,
  getBarcodes,
  addBarcode,
  getImages,
  addImage,
  getPrices,
  addPrice,
  getTaxes,
  addTax,
} from './product.controller.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { handleProductUpload } from '../../../middlewares/productUpload.middleware.js';
import {
  createProductSchema,
  updateProductSchema,
  updateStatusSchema,
  productIdParamSchema,
  productCodeParamSchema,
  getProductsQuerySchema,
  getAllProductsQuerySchema,
  checkProductCodeQuerySchema,
  addProductVariantSchema,
  addProductVariantItemSchema,
  updateProductVariantItemSchema,
  variantIdParamSchema,
  variantItemParamSchema,
  addProductBarcodeSchema,
  addProductPriceSchema,
  addProductImageSchema,
  addProductTaxSchema,
} from './product.validation.js';

const router = Router();

// GET /api/product-master/products - List products with pagination, search, and filters
router.get(
  '/',
  setApiContext({
    module: 'PRODUCT',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'LIST PRODUCTS',
    controller: 'productController.getProducts',
    service: 'productService.getProducts',
    operation: 'Fetch paginated list of products',
  }),
  validate(getProductsQuerySchema, 'query'),
  getProducts
);

// GET /api/product-master/products/all - List all products without pagination (for dropdowns)
router.get(
  '/all',
  setApiContext({
    module: 'PRODUCT',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'GET ALL PRODUCTS',
    controller: 'productController.getAllProducts',
    service: 'productService.getAllProducts',
    operation: 'Fetch all products for dropdown lists',
  }),
  validate(getAllProductsQuerySchema, 'query'),
  getAllProducts
);

// GET /api/product-master/products/check-code - Check if a product code is available
router.get(
  '/check-code',
  setApiContext({
    module: 'PRODUCT',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'CHECK PRODUCT CODE',
    controller: 'productController.checkProductCode',
    service: 'productService.checkProductCode',
    operation: 'Check if product code is available for company',
  }),
  validate(checkProductCodeQuerySchema, 'query'),
  checkProductCode
);

// GET /api/product-master/products/company/:companyId/code/:productCode - Get by company & code
router.get(
  '/company/:companyId/code/:productCode',
  setApiContext({
    module: 'PRODUCT',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'GET PRODUCT BY CODE',
    controller: 'productController.getProductByCode',
    service: 'productService.getProductByCode',
    operation: 'Fetch single product by company and product code',
  }),
  validate(productCodeParamSchema, 'params'),
  getProductByCode
);

// GET /api/product-master/products/:id/full - Get complete composite product with all related tables
router.get(
  '/:id/full',
  setApiContext({
    module: 'PRODUCT',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'GET FULL PRODUCT COMPOSITE',
    controller: 'productController.getFullProduct',
    service: 'productService.getFullProductById',
    operation: 'Fetch complete product with variants, barcodes, images, prices, and taxes',
  }),
  validate(productIdParamSchema, 'params'),
  getFullProduct
);

// GET /api/product-master/products/:id - Get product by primary key ID
router.get(
  '/:id',
  setApiContext({
    module: 'PRODUCT',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'GET PRODUCT BY ID',
    controller: 'productController.getProductById',
    service: 'productService.getProductById',
    operation: 'Fetch product details by ID',
  }),
  validate(productIdParamSchema, 'params'),
  getProductById
);

// POST /api/product-master/products - Create a new product (single product or composite)
router.post(
  '/',
  setApiContext({
    module: 'PRODUCT',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'CREATE PRODUCT',
    controller: 'productController.createProduct',
    service: 'productService.createProduct',
    operation: 'Create a new product with optional variants, barcodes, prices, images, and taxes',
  }),
  verifyToken,
  handleProductUpload,
  validate(createProductSchema, 'body'),
  createProduct
);

// PUT /api/product-master/products/:id - Update product
router.put(
  '/:id',
  setApiContext({
    module: 'PRODUCT',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'UPDATE PRODUCT',
    controller: 'productController.updateProduct',
    service: 'productService.updateProduct',
    operation: 'Update existing product details and images',
  }),
  verifyToken,
  handleProductUpload,
  validate(productIdParamSchema, 'params'),
  validate(updateProductSchema, 'body'),
  updateProduct
);

// PATCH /api/product-master/products/:id/status - Update product status
router.patch(
  '/:id/status',
  setApiContext({
    module: 'PRODUCT',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'UPDATE PRODUCT STATUS',
    controller: 'productController.updateStatus',
    service: 'productService.updateStatus',
    operation: 'Update product active status',
  }),
  verifyToken,
  validate(productIdParamSchema, 'params'),
  validate(updateStatusSchema, 'body'),
  updateStatus
);

// DELETE /api/product-master/products/:id - Delete product
router.delete(
  '/:id',
  setApiContext({
    module: 'PRODUCT',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'DELETE PRODUCT',
    controller: 'productController.deleteProduct',
    service: 'productService.deleteProduct',
    operation: 'Delete product by ID',
  }),
  verifyToken,
  validate(productIdParamSchema, 'params'),
  deleteProduct
);

// ============================================================================
// PRODUCT SUB-RESOURCE ROUTES (/api/product-master/products/:id/...)
// ============================================================================

router.get('/:id/variants', validate(productIdParamSchema, 'params'), getVariants);
router.post(
  '/:id/variants',
  verifyToken,
  validate(productIdParamSchema, 'params'),
  validate(addProductVariantSchema, 'body'),
  addVariant
);

router.get('/:id/variant-items', validate(productIdParamSchema, 'params'), getAllVariantItems);
router.get('/:id/variants/:variantId/items', validate(variantIdParamSchema, 'params'), getVariantItems);
router.post(
  '/:id/variants/:variantId/items',
  verifyToken,
  validate(variantIdParamSchema, 'params'),
  validate(addProductVariantItemSchema, 'body'),
  addVariantItem
);
router.put(
  '/:id/variants/:variantId/items/:itemId',
  verifyToken,
  validate(variantItemParamSchema, 'params'),
  validate(updateProductVariantItemSchema, 'body'),
  updateVariantItem
);
router.delete(
  '/:id/variants/:variantId/items/:itemId',
  verifyToken,
  validate(variantItemParamSchema, 'params'),
  deleteVariantItem
);

router.get('/:id/barcodes', validate(productIdParamSchema, 'params'), getBarcodes);
router.post(
  '/:id/barcodes',
  verifyToken,
  validate(productIdParamSchema, 'params'),
  validate(addProductBarcodeSchema, 'body'),
  addBarcode
);

router.get('/:id/images', validate(productIdParamSchema, 'params'), getImages);
router.post(
  '/:id/images',
  verifyToken,
  validate(productIdParamSchema, 'params'),
  validate(addProductImageSchema, 'body'),
  addImage
);

router.get('/:id/prices', validate(productIdParamSchema, 'params'), getPrices);
router.post(
  '/:id/prices',
  verifyToken,
  validate(productIdParamSchema, 'params'),
  validate(addProductPriceSchema, 'body'),
  addPrice
);

router.get('/:id/taxes', validate(productIdParamSchema, 'params'), getTaxes);
router.post(
  '/:id/taxes',
  verifyToken,
  validate(productIdParamSchema, 'params'),
  validate(addProductTaxSchema, 'body'),
  addTax
);

export default router;
