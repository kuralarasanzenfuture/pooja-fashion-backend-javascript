import * as variantItemService from './productVariantItem.service.js';
import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';

export const getVariantItems = async (req, res, next) => {
  try {
    const { items, pagination } = await variantItemService.getVariantItems(req.query);
    return sendSuccess(res, items, 'Product variant items retrieved successfully', 200, pagination);
  } catch (error) {
    return next(error);
  }
};

export const getVariantItemById = async (req, res, next) => {
  try {
    const item = await variantItemService.getVariantItemById(req.params.id);
    return sendSuccess(res, item, 'Product variant item retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getVariantItemsByVariantId = async (req, res, next) => {
  try {
    const items = await variantItemService.getVariantItemsByVariantId(req.params.variantId);
    return sendSuccess(res, items, 'Variant items retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getVariantItemsByProductId = async (req, res, next) => {
  try {
    const items = await variantItemService.getVariantItemsByProductId(req.params.productId);
    return sendSuccess(res, items, 'Product variant items retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const getVariantItemBySku = async (req, res, next) => {
  try {
    const item = await variantItemService.getVariantItemBySku(req.params.companyId, req.params.sku);
    return sendSuccess(res, item, 'Variant item retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export const createVariantItem = async (req, res, next) => {
  try {
    const data = {
      ...req.body,
      company_id: req.user?.company_id || req.user?.companyId || req.body.company_id,
      created_by: req.user?.id || req.user?.userId || req.body.created_by,
    };
    const item = await variantItemService.createVariantItem(data);
    return sendCreated(res, item, 'Product variant item created successfully');
  } catch (error) {
    return next(error);
  }
};

export const updateVariantItem = async (req, res, next) => {
  try {
    const data = {
      ...req.body,
      updated_by: req.user?.id || req.user?.userId || req.body.updated_by,
    };
    const item = await variantItemService.updateVariantItem(req.params.id, data);
    return sendSuccess(res, item, 'Product variant item updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updatedBy = req.user?.id || req.body.updated_by || null;
    const item = await variantItemService.updateStatus(req.params.id, req.body.is_active, updatedBy);
    return sendSuccess(res, item, 'Variant item status updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const deleteVariantItem = async (req, res, next) => {
  try {
    const result = await variantItemService.deleteVariantItem(req.params.id);
    return sendSuccess(res, result, 'Product variant item deleted successfully');
  } catch (error) {
    return next(error);
  }
};

export const addPriceToItem = async (req, res, next) => {
  try {
    const data = {
      ...req.body,
      created_by: req.user?.id || req.user?.userId || req.body.created_by,
    };
    const price = await variantItemService.addPriceToItem(req.params.id, data);
    return sendCreated(res, price, 'Price assigned to variant item successfully');
  } catch (error) {
    return next(error);
  }
};

export const getItemPrices = async (req, res, next) => {
  try {
    const prices = await variantItemService.getItemPrices(req.params.id);
    return sendSuccess(res, prices, 'Variant item prices retrieved successfully');
  } catch (error) {
    return next(error);
  }
};

export default {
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
};
