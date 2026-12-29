import * as service from './purchaseReport.service.js';
import { sendSuccess } from '../../../shared/utils/response.js';

export const getSummary = async (req, res, next) => {
  try {
    const result = await service.getPurchaseSummaryReport(req.query, req.user);
    return sendSuccess(res, result, 'Purchase summary report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getBySupplier = async (req, res, next) => {
  try {
    const result = await service.getPurchaseBySupplierReport(req.query, req.user);
    return sendSuccess(res, result, 'Purchase by supplier report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getByProduct = async (req, res, next) => {
  try {
    const result = await service.getPurchaseByProductReport(req.query, req.user);
    return sendSuccess(res, result, 'Purchase by product report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getReturns = async (req, res, next) => {
  try {
    const result = await service.getPurchaseReturnsReport(req.query, req.user);
    return sendSuccess(res, result, 'Purchase returns report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};
