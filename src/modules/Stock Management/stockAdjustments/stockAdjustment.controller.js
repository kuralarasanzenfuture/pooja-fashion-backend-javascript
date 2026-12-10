import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as adjService from './stockAdjustment.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { adjustments, meta } = await adjService.getStockAdjustments(req.query, req.user);
    return sendSuccess(res, adjustments, 'Stock adjustments retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const adjustment = await adjService.getStockAdjustmentById(req.params.id, req.user);
    return sendSuccess(res, adjustment, 'Stock adjustment retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await adjService.createStockAdjustment(req.body, req.user, req);
    return sendCreated(res, created, 'Stock adjustment created successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await adjService.updateStockAdjustment(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Stock adjustment updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const post = async (req, res, next) => {
  try {
    const posted = await adjService.postStockAdjustment(req.params.id, req.user, req);
    return sendSuccess(res, posted, 'Stock adjustment posted successfully');
  } catch (err) {
    return next(err);
  }
};

export const cancel = async (req, res, next) => {
  try {
    const cancelled = await adjService.cancelStockAdjustment(req.params.id, req.user, req);
    return sendSuccess(res, cancelled, 'Stock adjustment cancelled successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await adjService.deleteStockAdjustment(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Stock adjustment deleted successfully');
  } catch (err) {
    return next(err);
  }
};
