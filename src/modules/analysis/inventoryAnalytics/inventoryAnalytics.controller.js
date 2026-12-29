import * as service from './inventoryAnalytics.service.js';
import { sendSuccess } from '../../../shared/utils/response.js';

export const getInventoryOverview = async (req, res, next) => {
  try {
    const result = await service.getInventoryAnalyticsOverview(req.query, req.user);
    return sendSuccess(res, result, 'Inventory analytics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getTurnover = async (req, res, next) => {
  try {
    const result = await service.getInventoryTurnoverAnalytics(req.query, req.user);
    return sendSuccess(res, result, 'Inventory turnover analytics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getHealthAndAging = async (req, res, next) => {
  try {
    const result = await service.getInventoryHealthAndAgingAnalytics(req.query, req.user);
    return sendSuccess(res, result, 'Inventory health and aging analytics fetched successfully');
  } catch (error) {
    return next(error);
  }
};
