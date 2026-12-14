import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as retService from './salesReturn.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { sales_returns, meta } = await retService.getSalesReturns(req.query, req.user);
    return sendSuccess(res, sales_returns, 'Sales returns retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getBySaleId = async (req, res, next) => {
  try {
    const rows = await retService.getSalesReturnsBySaleId(req.params.saleId, req.user);
    return sendSuccess(res, rows, 'Sales returns for sale retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await retService.getSalesReturnStats(req.query, req.user);
    return sendSuccess(res, stats, 'Sales return statistics retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const ret = await retService.getSalesReturnById(req.params.id, req.user);
    return sendSuccess(res, ret, 'Sales return retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await retService.createSalesReturn(req.body, req.user, req);
    return sendCreated(res, created, 'Sales return created successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await retService.updateSalesReturn(req.params.id, req.body, req.user, req);
    return sendSuccess(res, updated, 'Sales return updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const post = async (req, res, next) => {
  try {
    const posted = await retService.postSalesReturn(req.params.id, req.body, req.user, req);
    return sendSuccess(res, posted, 'Sales return posted successfully');
  } catch (err) {
    return next(err);
  }
};

export const addRefunds = async (req, res, next) => {
  try {
    const result = await retService.addSalesReturnRefunds(req.params.id, req.body, req.user, req);
    return sendCreated(res, result, 'Sales return refunds recorded successfully');
  } catch (err) {
    return next(err);
  }
};

export const cancel = async (req, res, next) => {
  try {
    const cancelled = await retService.cancelSalesReturn(req.params.id, req.user, req);
    return sendSuccess(res, cancelled, 'Sales return cancelled successfully');
  } catch (err) {
    return next(err);
  }
};
