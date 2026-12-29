import * as service from './taxReport.service.js';
import { sendSuccess } from '../../../shared/utils/response.js';

export const getTaxSummary = async (req, res, next) => {
  try {
    const result = await service.getTaxSummaryReport(req.query, req.user);
    return sendSuccess(res, result, 'Tax summary report generated successfully');
  } catch (error) {
    return next(error);
  }
};

export const getGstSales = async (req, res, next) => {
  try {
    const result = await service.getGstSalesReport(req.query, req.user);
    return sendSuccess(res, result, 'GST sales report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getGstPurchases = async (req, res, next) => {
  try {
    const result = await service.getGstPurchasesReport(req.query, req.user);
    return sendSuccess(res, result, 'GST purchases report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getTaxCollection = async (req, res, next) => {
  try {
    const result = await service.getTaxCollectionReport(req.query, req.user);
    return sendSuccess(res, result, 'Tax collection report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};
