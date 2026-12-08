import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as discountService from './discount.service.js';

/**
 * GET /api/discounts or /api/product-master/discounts
 * List discounts with filters & pagination
 */
export const getAll = async (req, res, next) => {
  try {
    const { discounts, meta } = await discountService.getDiscounts(req.query, req.user);
    return sendSuccess(res, discounts, 'Discounts retrieved successfully', 200, meta);
  } catch (error) {
    return next(error);
  }
};

export const getDiscounts = getAll;

/**
 * GET /api/discounts/all or /api/product-master/discounts/all
 * List all discounts without pagination (for dropdowns / POS campaign selectors)
 */
export const getAllUnpaginated = async (req, res, next) => {
  try {
    const discounts = await discountService.getAllDiscounts(req.query, req.user);
    return sendSuccess(res, discounts, 'All discounts retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/discounts/stats or /api/product-master/discounts/stats
 * Get discount aggregate statistics for user company
 */
export const getStats = async (req, res, next) => {
  try {
    const stats = await discountService.getDiscountStats(req.query, req.user);
    return sendSuccess(res, stats, 'Discount statistics retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/discounts/:id or /api/product-master/discounts/:id
 * Retrieve single discount by ID
 */
export const getById = async (req, res, next) => {
  try {
    const discount = await discountService.getDiscountById(req.params.id, req.user);
    return sendSuccess(res, discount, 'Discount retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getDiscountById = getById;

/**
 * GET /api/discounts/code/:companyId/:discountCode or /api/discounts/code/:discountCode
 * Retrieve discount by company ID and code
 */
export const getByCode = async (req, res, next) => {
  try {
    const companyId = req.params.companyId || req.query.company_id || req.user?.company_id;
    const discount = await discountService.getDiscountByCode(
      companyId,
      req.params.discountCode,
      req.user
    );
    return sendSuccess(res, discount, 'Discount retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/discounts/company/:companyId
 * Retrieve all discounts for a company
 */
export const getByCompanyId = async (req, res, next) => {
  try {
    const discounts = await discountService.getDiscountsByCompanyId(
      req.params.companyId,
      {
        isActive: req.query.is_active !== undefined ? req.query.is_active === 'true' : null,
      },
      req.user
    );
    return sendSuccess(res, discounts, 'Company discounts retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/discounts or /api/product-master/discounts
 * Create a new discount campaign
 */
export const create = async (req, res, next) => {
  try {
    const data = {
      ...req.body,
      created_by: req.user?.id || req.body.created_by,
    };
    const discount = await discountService.createDiscount(data, req.user, req);
    return sendCreated(res, discount, 'Discount created successfully');
  } catch (error) {
    return next(error);
  }
};

export const createDiscount = create;

/**
 * PUT /api/discounts/:id or /api/product-master/discounts/:id
 * Update an existing discount
 */
export const update = async (req, res, next) => {
  try {
    const data = {
      ...req.body,
      updated_by: req.user?.id || req.body.updated_by,
    };
    const discount = await discountService.updateDiscount(req.params.id, data, req.user, req);
    return sendSuccess(res, discount, 'Discount updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const updateDiscount = update;

/**
 * PATCH /api/discounts/:id/status or /api/product-master/discounts/:id/status
 * Toggle active status of a discount
 */
export const updateStatus = async (req, res, next) => {
  try {
    const { is_active } = req.body;
    const discount = await discountService.updateDiscountStatus(
      req.params.id,
      is_active,
      req.user,
      req
    );
    return sendSuccess(res, discount, 'Discount status updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const updateDiscountStatus = updateStatus;

/**
 * DELETE /api/discounts/:id or /api/product-master/discounts/:id
 * Delete a discount record
 */
export const deleteDiscount = async (req, res, next) => {
  try {
    await discountService.deleteDiscount(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Discount deleted successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/discounts/seed-defaults or /api/discounts/seed/:companyId
 * Seed standard retail promotional discount templates for a company
 */
export const seedDefaults = async (req, res, next) => {
  try {
    const companyId =
      req.body?.company_id || req.body?.companyId || req.params?.companyId || req.user?.company_id;
    const result = await discountService.seedStandardDiscounts(companyId, req.user, req);
    return sendCreated(res, result, 'Standard promotional discounts seeded successfully');
  } catch (error) {
    return next(error);
  }
};

export const seedStandardDiscounts = seedDefaults;

/**
 * POST /api/discounts/calculate or /api/product-master/discounts/calculate
 * Real-time POS checkout discount deduction and savings calculation
 */
export const calculateDiscount = async (req, res, next) => {
  try {
    const result = await discountService.calculateDiscount(req.body, req.user);
    return sendSuccess(res, result, 'Discount calculated successfully');
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/discounts/check-name or /api/product-master/discounts/check-name
 * Check whether a discount name already exists for a company
 */
export const checkDiscountName = async (req, res, next) => {
  try {
    const name = req.query.name || req.query.discount_name;
    const companyId = req.query.company_id || req.query.companyId;
    const excludeId = req.query.exclude_id || req.query.excludeId;

    const result = await discountService.checkDiscountNameExists({
      name,
      companyId,
      excludeId,
      user: req.user,
    });

    return sendSuccess(res, result, result.message);
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/discounts/check-code or /api/product-master/discounts/check-code
 * Check whether a discount code already exists for a company
 */
export const checkDiscountCode = async (req, res, next) => {
  try {
    const code = req.query.code || req.query.discount_code;
    const companyId = req.query.company_id || req.query.companyId;
    const excludeId = req.query.exclude_id || req.query.excludeId;

    const result = await discountService.checkDiscountCodeExists({
      code,
      companyId,
      excludeId,
      user: req.user,
    });

    return sendSuccess(res, result, result.message);
  } catch (error) {
    return next(error);
  }
};

export default {
  getAll,
  getDiscounts,
  getAllUnpaginated,
  getStats,
  getById,
  getDiscountById,
  getByCode,
  getByCompanyId,
  create,
  createDiscount,
  update,
  updateDiscount,
  updateStatus,
  updateDiscountStatus,
  deleteDiscount,
  seedDefaults,
  seedStandardDiscounts,
  calculateDiscount,
  checkDiscountName,
  checkDiscountCode,
};
