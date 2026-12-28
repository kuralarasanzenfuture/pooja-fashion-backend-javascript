import * as productService from './product.service.js';
import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';

/**
 * GET /api/product-master/products
 * List products with pagination, search, and filters
 */
export const getProducts = async (req, res, next) => {
  try {
    const { products, pagination } = await productService.getProducts(req.query);
    return sendSuccess(res, products, 'Products retrieved successfully', 200, pagination);
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/product-master/products/all
 * Retrieve all products unpaginated (for dropdown lists)
 */
export const getAllProducts = async (req, res, next) => {
  try {
    const products = await productService.getAllProducts(req.query);
    return sendSuccess(res, products, 'All products retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/product-master/products/check-code
 * Check if a product code is available
 */
export const checkProductCode = async (req, res, next) => {
  try {
    const companyId = req.user?.company_id || req.user?.companyId || req.query.company_id || req.query.companyId;
    const result = await productService.checkProductCode(companyId, req.query.code, req.query.exclude_id);
    return sendSuccess(res, result, 'Product code availability checked');
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/product-master/products/:id
 * Retrieve a single product by primary key ID (supports ?include=all or ?full=true)
 */
export const getProductById = async (req, res, next) => {
  try {
    const isFull = req.query.full === 'true' || req.query.include === 'all';
    const product = await productService.getProductById(req.params.id, { includeFull: isFull });
    return sendSuccess(res, product, 'Product retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/product-master/products/:id/full
 * Retrieve complete composite product with all 6 tables populated
 */
export const getFullProduct = async (req, res, next) => {
  try {
    const product = await productService.getFullProductById(req.params.id);
    return sendSuccess(res, product, 'Full product retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/product-master/products/company/:companyId/code/:productCode
 * Retrieve a single product by company ID and code
 */
export const getProductByCode = async (req, res, next) => {
  try {
    const product = await productService.getProductByCode(
      req.params.companyId,
      req.params.productCode
    );
    return sendSuccess(res, product, 'Product retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/product-master/products
 * Create a new product (simple or complete 6-table composite)
 */
export const createProduct = async (req, res, next) => {
  try {
    const rawData = req.body.product ? { ...req.body.product, ...req.body } : req.body;
    const companyId =
      req.user?.company_id ||
      req.user?.companyId ||
      rawData.company_id ||
      req.body.product?.company_id;

    const data = {
      ...rawData,
      company_id: companyId,
      created_by: req.user?.id || req.user?.userId || rawData.created_by,
    };
    const product = await productService.createProduct(data, req.user, req);
    return sendCreated(res, product, 'Product created successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/product-master/products/:id
 * Update an existing product
 */
export const updateProduct = async (req, res, next) => {
  try {
    const data = {
      ...req.body,
      updated_by: req.user?.id || req.body.updated_by,
    };
    const product = await productService.updateProduct(req.params.id, data, req.user, req);
    return sendSuccess(res, product, 'Product updated successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * PATCH /api/product-master/products/:id/status
 * Update product active status
 */
export const updateStatus = async (req, res, next) => {
  try {
    const updatedBy = req.user?.id || req.body.updated_by || null;
    const product = await productService.updateStatus(
      req.params.id,
      req.body.is_active,
      updatedBy,
      req.user,
      req
    );
    return sendSuccess(res, product, 'Product status updated successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/product-master/products/:id
 * Delete a product by ID
 */
export const deleteProduct = async (req, res, next) => {
  try {
    const result = await productService.deleteProduct(req.params.id, req.user, req);
    return sendSuccess(res, result, 'Product deleted successfully');
  } catch (error) {
    return next(error);
  }
};

// ============================================================================
// SUB-RESOURCE CONTROLLER HANDLERS
// ============================================================================

export const getVariants = async (req, res, next) => {
  try {
    const variants = await productService.getProductVariants(req.params.id);
    return sendSuccess(res, variants, 'Product variants retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const addVariant = async (req, res, next) => {
  try {
    const data = {
      ...req.body,
      company_id: req.user?.company_id || req.user?.companyId || req.body.company_id,
      created_by: req.user?.id || req.user?.userId || req.body.created_by,
    };
    const variant = await productService.addProductVariant(req.params.id, data);
    return sendCreated(res, variant, 'Product variant added successfully');
  } catch (error) {
    return next(error);
  }
};

export const getBarcodes = async (req, res, next) => {
  try {
    const barcodes = await productService.getProductBarcodes(req.params.id);
    return sendSuccess(res, barcodes, 'Product barcodes retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getVariantItems = async (req, res, next) => {
  try {
    const items = await productService.getProductVariantItems(req.params.id, req.params.variantId);
    return sendSuccess(res, items, 'Variant items retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getAllVariantItems = async (req, res, next) => {
  try {
    const items = await productService.getAllProductVariantItems(req.params.id);
    return sendSuccess(res, items, 'Product variant items retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const addVariantItem = async (req, res, next) => {
  try {
    const data = {
      ...req.body,
      company_id: req.user?.company_id || req.user?.companyId || req.body.company_id,
      created_by: req.user?.id || req.user?.userId || req.body.created_by,
    };
    const item = await productService.addProductVariantItem(req.params.id, req.params.variantId, data);
    return sendCreated(res, item, 'Variant item added successfully');
  } catch (error) {
    return next(error);
  }
};

export const updateVariantItem = async (req, res, next) => {
  try {
    const data = {
      ...req.body,
      company_id: req.user?.company_id || req.user?.companyId || req.body.company_id,
      updated_by: req.user?.id || req.user?.userId || req.body.updated_by,
    };
    const item = await productService.updateProductVariantItem(req.params.id, req.params.variantId, req.params.itemId, data);
    return sendSuccess(res, item, 'Variant item updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const deleteVariantItem = async (req, res, next) => {
  try {
    const item = await productService.deleteProductVariantItem(req.params.id, req.params.variantId, req.params.itemId);
    return sendSuccess(res, item, 'Variant item deleted successfully');
  } catch (error) {
    return next(error);
  }
};

export const addBarcode = async (req, res, next) => {
  try {
    const data = {
      ...req.body,
      company_id: req.user?.company_id || req.user?.companyId || req.body.company_id,
      created_by: req.user?.id || req.user?.userId || req.body.created_by,
    };
    const barcode = await productService.addProductBarcode(req.params.id, data);
    return sendCreated(res, barcode, 'Product barcode added successfully');
  } catch (error) {
    return next(error);
  }
};

export const getImages = async (req, res, next) => {
  try {
    const images = await productService.getProductImages(req.params.id);
    return sendSuccess(res, images, 'Product images retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const addImage = async (req, res, next) => {
  try {
    const data = {
      ...req.body,
      company_id: req.user?.company_id || req.user?.companyId || req.body.company_id,
      created_by: req.user?.id || req.user?.userId || req.body.created_by,
    };
    const image = await productService.addProductImage(req.params.id, data);
    return sendCreated(res, image, 'Product image added successfully');
  } catch (error) {
    return next(error);
  }
};

export const getPrices = async (req, res, next) => {
  try {
    const prices = await productService.getProductPrices(req.params.id);
    return sendSuccess(res, prices, 'Product prices retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const addPrice = async (req, res, next) => {
  try {
    const data = {
      ...req.body,
      company_id: req.user?.company_id || req.user?.companyId || req.body.company_id,
      created_by: req.user?.id || req.user?.userId || req.body.created_by,
    };
    const price = await productService.addProductPrice(req.params.id, data);
    return sendCreated(res, price, 'Product price added successfully');
  } catch (error) {
    return next(error);
  }
};

export const getTaxes = async (req, res, next) => {
  try {
    const taxes = await productService.getProductTaxes(req.params.id);
    return sendSuccess(res, taxes, 'Product taxes retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const addTax = async (req, res, next) => {
  try {
    const data = {
      ...req.body,
      company_id: req.user?.company_id || req.user?.companyId || req.body.company_id,
      created_by: req.user?.id || req.user?.userId || req.body.created_by,
    };
    const tax = await productService.addProductTax(req.params.id, data);
    return sendCreated(res, tax, 'Product tax added successfully');
  } catch (error) {
    return next(error);
  }
};

export default {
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
};
