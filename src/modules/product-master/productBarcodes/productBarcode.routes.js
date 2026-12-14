import { Router } from 'express';
import {
  getBarcodes,
  getBarcodeById,
  scanBarcode,
  getMissingVariants,
  previewBarcode,
  getBarcodesByVariantId,
  autoGenerateBarcode,
  createBarcode,
  updateBarcode,
  updateStatus,
  setPrimaryBarcode,
  deleteBarcode,
} from './productBarcode.controller.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { verifyToken } from '../../../middlewares/auth.middleware.js';
import { setApiContext } from '../../../middlewares/apiLogger.middleware.js';
import {
  createProductBarcodeSchema,
  autoGenerateBarcodeSchema,
  previewBarcodeSchema,
  getMissingVariantsQuerySchema,
  updateProductBarcodeSchema,
  updateStatusSchema,
  barcodeIdParamSchema,
  scanBarcodeParamSchema,
  variantIdParamSchema,
  getProductBarcodesQuerySchema,
} from './productBarcode.validation.js';

const router = Router();

// GET /api/product-master/product-barcodes - List barcodes with filters
router.get('/', validate(getProductBarcodesQuerySchema, 'query'), getBarcodes);

// GET /api/product-master/product-barcodes/missing-variants - List variants without barcodes
router.get(
  '/missing-variants',
  verifyToken,
  validate(getMissingVariantsQuerySchema, 'query'),
  getMissingVariants
);

// POST /api/product-master/product-barcodes/preview - Preview generated barcode format
router.post('/preview', verifyToken, validate(previewBarcodeSchema, 'body'), previewBarcode);

// GET /api/product-master/product-barcodes/scan/:companyId/:barcode - POS barcode scan
router.get(
  '/scan/:companyId/:barcode',
  validate(scanBarcodeParamSchema, 'params'),
  scanBarcode
);

// GET /api/product-master/product-barcodes/variant/:variantId - Get barcodes for a variant
router.get(
  '/variant/:variantId',
  validate(variantIdParamSchema, 'params'),
  getBarcodesByVariantId
);

// POST /api/product-master/product-barcodes/auto-generate - Backend auto-generation
router.post(
  '/auto-generate',
  setApiContext({
    module: 'PRODUCT_BARCODE',
    category: 'PRODUCT MANAGEMENT',
    subcategory: 'AUTO GENERATE BARCODE',
    controller: 'productBarcodeController.autoGenerateBarcode',
    service: 'productBarcodeService.autoGenerateBarcodes',
    operation: 'Automatically generate unique GS1/Internal barcode on backend',
  }),
  verifyToken,
  validate(autoGenerateBarcodeSchema, 'body'),
  autoGenerateBarcode
);

// GET /api/product-master/product-barcodes/:id - Get barcode by ID
router.get('/:id', validate(barcodeIdParamSchema, 'params'), getBarcodeById);

// POST /api/product-master/product-barcodes - Create a new barcode (auto-generates if barcode omitted)
router.post('/', verifyToken, validate(createProductBarcodeSchema, 'body'), createBarcode);

// PUT /api/product-master/product-barcodes/:id - Update barcode
router.put(
  '/:id',
  verifyToken,
  validate(barcodeIdParamSchema, 'params'),
  validate(updateProductBarcodeSchema, 'body'),
  updateBarcode
);

// PATCH /api/product-master/product-barcodes/:id/status - Update active status
router.patch(
  '/:id/status',
  verifyToken,
  validate(barcodeIdParamSchema, 'params'),
  validate(updateStatusSchema, 'body'),
  updateStatus
);

// POST /api/product-master/product-barcodes/:id/set-primary - Set barcode as primary
router.post(
  '/:id/set-primary',
  verifyToken,
  validate(barcodeIdParamSchema, 'params'),
  setPrimaryBarcode
);

// DELETE /api/product-master/product-barcodes/:id - Delete barcode
router.delete('/:id', verifyToken, validate(barcodeIdParamSchema, 'params'), deleteBarcode);

export default router;
