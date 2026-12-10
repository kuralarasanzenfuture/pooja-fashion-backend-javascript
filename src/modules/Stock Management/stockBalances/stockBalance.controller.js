import { sendSuccess } from '../../../shared/utils/response.js';
import * as balanceService from './stockBalance.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { balances, meta } = await balanceService.getStockBalances(req.query, req.user);
    return sendSuccess(res, balances, 'Stock balances retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getSummary = async (req, res, next) => {
  try {
    const summary = await balanceService.getStockBalanceSummary(req.query, req.user);
    return sendSuccess(res, summary, 'Stock balance valuation summary retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getLowStock = async (req, res, next) => {
  try {
    const { balances, meta } = await balanceService.getLowStockReport(req.query, req.user);
    return sendSuccess(res, balances, 'Low stock report retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getByLocation = async (req, res, next) => {
  try {
    const balances = await balanceService.getStockBalancesByLocation(
      req.params.locationId,
      req.query,
      req.user
    );
    return sendSuccess(res, balances, 'Location stock balances retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getByVariant = async (req, res, next) => {
  try {
    const balances = await balanceService.getStockBalancesByVariant(
      req.params.variantId,
      req.query,
      req.user
    );
    return sendSuccess(res, balances, 'Variant stock balances retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const balance = await balanceService.getStockBalanceById(req.params.id, req.user);
    return sendSuccess(res, balance, 'Stock balance retrieved successfully');
  } catch (err) {
    return next(err);
  }
};
