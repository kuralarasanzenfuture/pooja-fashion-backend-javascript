import { Router } from 'express';
import { createCompleteProduct } from './addProduct.controller.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import { handleProductUpload } from '../../../middlewares/productUpload.middleware.js';
import { combinedAddProductSchema } from './addProduct.validation.js';

const router = Router();

// POST /api/product-master/add-products - One combined save API for Product + Variants + SKUs + Prices + Images
router.post(
  '/',
  setApiContext({
    module: 'PRODUCT',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'ADD COMPLETE PRODUCT',
    controller: 'addProductController.createCompleteProduct',
    service: 'addProductService.createCompleteProduct',
    operation: 'Save complete product with variants, SKUs, prices, barcodes, and images in one transaction',
  }),
  verifyToken,
  handleProductUpload,
  validate(combinedAddProductSchema, 'body'),
  createCompleteProduct
);

export default router;
