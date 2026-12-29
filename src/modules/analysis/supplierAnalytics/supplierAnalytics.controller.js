import * as service from './supplierAnalytics.service.js';
import { sendSuccess } from '../../../shared/utils/response.js';

export const getSupplierOverview = async (req, res, next) => {
  try {
    const result = await service.getSupplierAnalyticsOverview(req.query, req.user);
    return sendSuccess(res, result, 'Supplier analytics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getPerformance = async (req, res, next) => {
  try {
    const result = await service.getSupplierPerformanceAnalytics(req.query, req.user);
    return sendSuccess(res, result, 'Supplier performance scorecard fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getSpendAndPayables = async (req, res, next) => {
  try {
    const result = await service.getSupplierSpendAndPayablesAnalytics(req.query, req.user);
    return sendSuccess(res, result, 'Supplier spend and payables analytics fetched successfully');
  } catch (error) {
    return next(error);
  }
};
