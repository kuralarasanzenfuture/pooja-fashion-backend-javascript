import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as productDiscountService from './productDiscount.service.js';

/**
 * GET /api/product-discounts (and /api/product-master/product-discounts)
 * Lists product discount mappings with filters, search & pagination
 */
export const getProductDiscounts = async (req, res, next) => {
  try {
    const { product_discounts, meta } =
      await productDiscountService.getProductDiscounts(req.query, req.user);
    return sendSuccess(
      res,
      product_discounts,
      'Product discounts retrieved successfully',
      200,
      meta
    );
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/product-discounts/all
 * Lists all product discount mappings without pagination
 */
export const getAllUnpaginated = async (req, res, next) => {
  try {
    const discounts = await productDiscountService.getAllProductDiscounts(req.query, req.user);
    return sendSuccess(res, discounts, 'All product discounts retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/product-discounts/stats
 * Retrieves product discount mapping statistics for company
 */
export const getStats = async (req, res, next) => {
  try {
    const stats = await productDiscountService.getProductDiscountStats(req.query, req.user);
    return sendSuccess(res, stats, 'Product discount statistics retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/product-discounts/:id
 * Gets a single product discount mapping by ID
 */
export const getProductDiscountById = async (req, res, next) => {
  try {
    const productDiscount = await productDiscountService.getProductDiscountById(
      req.params.id,
      req.user
    );
    return sendSuccess(res, productDiscount, 'Product discount retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/product-discounts/company/:companyId
 * Gets all product discount mappings for a specific company
 */
export const getProductDiscountsByCompanyId = async (req, res, next) => {
  try {
    const discounts = await productDiscountService.getProductDiscountsByCompanyId(
      req.params.companyId,
      req.query,
      req.user
    );
    return sendSuccess(res, discounts, 'Company product discounts retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/product-discounts/product/:productId
 * Gets all discounts assigned to a product and its variants
 */
export const getProductDiscountsByProductId = async (req, res, next) => {
  try {
    const discounts = await productDiscountService.getProductDiscountsByProductId(
      req.params.productId,
      req.query,
      req.user
    );
    return sendSuccess(res, discounts, 'Product discounts retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/product-discounts/variant/:variantId
 * Gets all discount mappings assigned to a specific variant
 */
export const getProductDiscountsByVariantId = async (req, res, next) => {
  try {
    const discounts = await productDiscountService.getProductDiscountsByVariantId(
      req.params.variantId,
      req.query,
      req.user
    );
    return sendSuccess(res, discounts, 'Variant discounts retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/product-discounts/discount/:discountId
 * Gets all product mappings for a specific discount campaign
 */
export const getProductDiscountsByDiscountId = async (req, res, next) => {
  try {
    const discounts = await productDiscountService.getProductDiscountsByDiscountId(
      req.params.discountId,
      req.query,
      req.user
    );
    return sendSuccess(res, discounts, 'Discount product mappings retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/product-discounts/resolve
 * Resolves effective discount for POS checkout
 */
export const resolveDiscount = async (req, res, next) => {
  try {
    const resolved = await productDiscountService.resolveEffectiveDiscount(req.query, req.user);
    return sendSuccess(res, resolved, 'Effective discount resolved successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/product-discounts
 * Creates a new product discount mapping
 */
export const createProductDiscount = async (req, res, next) => {
  try {
    const productDiscount = await productDiscountService.createProductDiscount(
      req.body,
      req.user || req.body.created_by,
      req
    );
    return sendCreated(res, productDiscount, 'Product discount created successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/product-discounts/:id
 * Updates an existing product discount mapping
 */
export const updateProductDiscount = async (req, res, next) => {
  try {
    const updated = await productDiscountService.updateProductDiscount(
      req.params.id,
      req.body,
      req.user || req.body.updated_by,
      req
    );
    return sendSuccess(res, updated, 'Product discount updated successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * PATCH /api/product-discounts/:id/status
 * Toggles active status of a product discount mapping
 */
export const updateProductDiscountStatus = async (req, res, next) => {
  try {
    const { is_active } = req.body;
    const updated = await productDiscountService.updateProductDiscountStatus(
      req.params.id,
      is_active,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Product discount status updated successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/product-discounts/:id/set-primary
 * Sets a discount mapping as primary
 */
export const setPrimaryProductDiscount = async (req, res, next) => {
  try {
    const updated = await productDiscountService.setPrimaryProductDiscount(
      req.params.id,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Primary product discount set successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * DELETE /api/product-discounts/:id
 * Deletes a product discount record
 */
export const deleteProductDiscount = async (req, res, next) => {
  try {
    await productDiscountService.deleteProductDiscount(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Product discount deleted successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/product-discounts/bulk-assign
 * Bulk assigns a discount to multiple products
 */
export const bulkAssignDiscount = async (req, res, next) => {
  try {
    const result = await productDiscountService.bulkAssignDiscount(
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, result, 'Discounts assigned to products successfully');
  } catch (error) {
    return next(error);
  }
};

// Standardized short aliases aligned with sibling Product Master controllers
export const getAll = getProductDiscounts;
export const getById = getProductDiscountById;
export const getByCompanyId = getProductDiscountsByCompanyId;
export const getByProductId = getProductDiscountsByProductId;
export const getByVariantId = getProductDiscountsByVariantId;
export const getByDiscountId = getProductDiscountsByDiscountId;
export const create = createProductDiscount;
export const update = updateProductDiscount;
export const updateStatus = updateProductDiscountStatus;
export const setPrimary = setPrimaryProductDiscount;
export const remove = deleteProductDiscount;
export const bulkAssign = bulkAssignDiscount;
