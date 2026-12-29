import * as service from './supplierReport.service.js';
import { sendSuccess } from '../../../shared/utils/response.js';

export const getSupplierPurchases = async (req, res, next) => {
  try {
    const result = await service.getSupplierPurchasesReport(req.query, req.user);
    return sendSuccess(res, result, 'Supplier purchases report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getSupplierDue = async (req, res, next) => {
  try {
    const result = await service.getSupplierDueReport(req.query, req.user);
    return sendSuccess(res, result, 'Supplier due report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getSupplierStatements = async (req, res, next) => {
  try {
    const result = await service.getSupplierStatementsReport(req.query, req.user);
    return sendSuccess(res, result, 'Supplier statement report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};
