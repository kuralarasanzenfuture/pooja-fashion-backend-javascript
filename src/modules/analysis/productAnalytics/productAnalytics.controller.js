import * as service from './productAnalytics.service.js';
import { sendSuccess } from '../../../shared/utils/response.js';

export const getProductOverview = async (req, res, next) => {
  try {
    const result = await service.getProductAnalyticsOverview(req.query, req.user);
    return sendSuccess(res, result, 'Product analytics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getAbcClassification = async (req, res, next) => {
  try {
    const result = await service.getProductAbcAnalytics(req.query, req.user);
    return sendSuccess(res, result, 'Product ABC analytics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getAttributes = async (req, res, next) => {
  try {
    const result = await service.getProductAttributesAnalytics(req.query, req.user);
    return sendSuccess(res, result, 'Product attribute analytics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getReturnsAndDiscounts = async (req, res, next) => {
  try {
    const result = await service.getProductReturnsAndDiscountsAnalytics(req.query, req.user);
    return sendSuccess(res, result, 'Product return and discount analytics fetched successfully');
  } catch (error) {
    return next(error);
  }
};
