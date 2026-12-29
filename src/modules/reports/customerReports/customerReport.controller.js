import * as service from './customerReport.service.js';
import { sendSuccess } from '../../../shared/utils/response.js';

export const getCustomerSales = async (req, res, next) => {
  try {
    const result = await service.getCustomerSalesReport(req.query, req.user);
    return sendSuccess(res, result, 'Customer sales report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getCustomerDue = async (req, res, next) => {
  try {
    const result = await service.getCustomerDueReport(req.query, req.user);
    return sendSuccess(res, result, 'Customer due report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getCustomerStatements = async (req, res, next) => {
  try {
    const result = await service.getCustomerStatementsReport(req.query, req.user);
    return sendSuccess(res, result, 'Customer statement report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};
