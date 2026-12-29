import * as service from './inventoryReport.service.js';
import { sendSuccess } from '../../../shared/utils/response.js';

export const getCurrentStock = async (req, res, next) => {
  try {
    const result = await service.getCurrentStockReport(req.query, req.user);
    return sendSuccess(res, result, 'Current stock report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getStockMovement = async (req, res, next) => {
  try {
    const result = await service.getStockMovementReport(req.query, req.user);
    return sendSuccess(res, result, 'Stock movement report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getStockValuation = async (req, res, next) => {
  try {
    const result = await service.getStockValuationReport(req.query, req.user);
    return sendSuccess(res, result, 'Stock valuation report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getLowStock = async (req, res, next) => {
  try {
    const result = await service.getLowStockReport(req.query, req.user);
    return sendSuccess(res, result, 'Low stock report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getDeadStock = async (req, res, next) => {
  try {
    const result = await service.getDeadStockReport(req.query, req.user);
    return sendSuccess(res, result, 'Dead stock report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getFastMoving = async (req, res, next) => {
  try {
    const result = await service.getFastMovingReport(req.query, req.user);
    return sendSuccess(res, result, 'Fast moving products report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getSlowMoving = async (req, res, next) => {
  try {
    const result = await service.getSlowMovingReport(req.query, req.user);
    return sendSuccess(res, result, 'Slow moving products report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};
