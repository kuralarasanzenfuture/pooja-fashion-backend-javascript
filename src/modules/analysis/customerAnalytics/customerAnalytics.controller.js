import * as service from './customerAnalytics.service.js';
import { sendSuccess } from '../../../shared/utils/response.js';

export const getCustomerOverview = async (req, res, next) => {
  try {
    const result = await service.getCustomerAnalyticsOverview(req.query, req.user);
    return sendSuccess(res, result, 'Customer analytics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getSegments = async (req, res, next) => {
  try {
    const result = await service.getCustomerSegmentsAnalytics(req.query, req.user);
    return sendSuccess(res, result, 'Customer segmentation analytics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getRetentionAndRisk = async (req, res, next) => {
  try {
    const result = await service.getCustomerRetentionAndRiskAnalytics(req.query, req.user);
    return sendSuccess(res, result, 'Customer retention and risk analytics fetched successfully');
  } catch (error) {
    return next(error);
  }
};
