import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as exService from './salesExchange.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { sales_exchanges, meta } = await exService.getSalesExchanges(req.query, req.user);
    return sendSuccess(res, sales_exchanges, 'Sales exchanges retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await exService.getSalesExchangeStats(req.query, req.user);
    return sendSuccess(res, stats, 'Sales exchange statistics retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const ex = await exService.getSalesExchangeById(req.params.id, req.user);
    return sendSuccess(res, ex, 'Sales exchange retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await exService.createSalesExchange(req.body, req.user, req);
    return sendCreated(res, created, 'Sales exchange created successfully');
  } catch (err) {
    return next(err);
  }
};

export const post = async (req, res, next) => {
  try {
    const posted = await exService.postSalesExchange(req.params.id, req.body, req.user, req);
    return sendSuccess(res, posted, 'Sales exchange posted successfully');
  } catch (err) {
    return next(err);
  }
};

export const cancel = async (req, res, next) => {
  try {
    const cancelled = await exService.cancelSalesExchange(req.params.id, req.user, req);
    return sendSuccess(res, cancelled, 'Sales exchange cancelled successfully');
  } catch (err) {
    return next(err);
  }
};
