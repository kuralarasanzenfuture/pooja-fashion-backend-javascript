import * as service from './profitAnalytics.service.js';
import { sendSuccess } from '../../../shared/utils/response.js';

export const getProfitOverview = async (req, res, next) => {
  try {
    const result = await service.getProfitAnalyticsOverview(req.query, req.user);
    return sendSuccess(res, result, 'Profit analytics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getMargins = async (req, res, next) => {
  try {
    const result = await service.getProfitMarginsAnalytics(req.query, req.user);
    return sendSuccess(res, result, 'Profit margin analytics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getTrendsAndBranches = async (req, res, next) => {
  try {
    const result = await service.getProfitTrendsAndBranchesAnalytics(req.query, req.user);
    return sendSuccess(res, result, 'Profit trends and branch analytics fetched successfully');
  } catch (error) {
    return next(error);
  }
};
