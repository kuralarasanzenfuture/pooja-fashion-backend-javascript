import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as countService from './stockCount.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { counts, meta } = await countService.getStockCounts(req.query, req.user);
    return sendSuccess(res, counts, 'Stock counts retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const count = await countService.getStockCountById(req.params.id, req.user);
    return sendSuccess(res, count, 'Stock count retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await countService.createStockCount(req.body, req.user, req);
    return sendCreated(res, created, 'Stock count created successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await countService.updateStockCount(req.params.id, req.body, req.user, req);
    return sendSuccess(res, updated, 'Stock count updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const start = async (req, res, next) => {
  try {
    const started = await countService.startStockCount(req.params.id, req.user, req);
    return sendSuccess(res, started, 'Stock count moved to in_progress successfully');
  } catch (err) {
    return next(err);
  }
};

export const complete = async (req, res, next) => {
  try {
    const completed = await countService.completeStockCount(req.params.id, req.body, req.user, req);
    return sendSuccess(res, completed, 'Stock count completed successfully');
  } catch (err) {
    return next(err);
  }
};

export const post = async (req, res, next) => {
  try {
    const posted = await countService.postStockCount(req.params.id, req.user, req);
    return sendSuccess(res, posted, 'Stock count posted successfully');
  } catch (err) {
    return next(err);
  }
};

export const cancel = async (req, res, next) => {
  try {
    const cancelled = await countService.cancelStockCount(req.params.id, req.user, req);
    return sendSuccess(res, cancelled, 'Stock count cancelled successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await countService.deleteStockCount(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Stock count deleted successfully');
  } catch (err) {
    return next(err);
  }
};
