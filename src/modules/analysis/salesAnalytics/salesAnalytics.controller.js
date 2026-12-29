import * as service from './salesAnalytics.service.js';
import { sendSuccess } from '../../../shared/utils/response.js';

export const getSalesOverview = async (req, res, next) => {
  try {
    const result = await service.getSalesAnalyticsOverview(req.query, req.user);
    return sendSuccess(res, result, 'Sales analytics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getSalesTrends = async (req, res, next) => {
  try {
    const result = await service.getSalesTrendsAnalytics(req.query, req.user);
    return sendSuccess(res, result, 'Sales trend analytics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getPeakHours = async (req, res, next) => {
  try {
    const result = await service.getSalesPeakHoursAnalytics(req.query, req.user);
    return sendSuccess(res, result, 'Peak hours analytics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getChannels = async (req, res, next) => {
  try {
    const result = await service.getSalesChannelsAnalytics(req.query, req.user);
    return sendSuccess(res, result, 'Sales channels and branch analytics fetched successfully');
  } catch (error) {
    return next(error);
  }
};
