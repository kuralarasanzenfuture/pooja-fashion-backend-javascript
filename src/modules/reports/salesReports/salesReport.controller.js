import * as service from './salesReport.service.js';
import { sendSuccess } from '../../../shared/utils/response.js';

export const getDailySales = async (req, res, next) => {
  try {
    const result = await service.getDailySalesReport(req.query, req.user);
    return sendSuccess(res, result, 'Daily sales report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getMonthlySales = async (req, res, next) => {
  try {
    const result = await service.getMonthlySalesReport(req.query, req.user);
    return sendSuccess(res, result, 'Monthly sales report generated successfully');
  } catch (error) {
    return next(error);
  }
};

export const getSalesByProduct = async (req, res, next) => {
  try {
    const result = await service.getSalesByProductReport(req.query, req.user);
    return sendSuccess(res, result, 'Sales by product report generated successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getSalesByCategory = async (req, res, next) => {
  try {
    const result = await service.getSalesByCategoryReport(req.query, req.user);
    return sendSuccess(res, result, 'Sales by category report generated successfully');
  } catch (error) {
    return next(error);
  }
};

export const getSalesByBrand = async (req, res, next) => {
  try {
    const result = await service.getSalesByBrandReport(req.query, req.user);
    return sendSuccess(res, result, 'Sales by brand report generated successfully');
  } catch (error) {
    return next(error);
  }
};

export const getSalesByEmployee = async (req, res, next) => {
  try {
    const result = await service.getSalesByEmployeeReport(req.query, req.user);
    return sendSuccess(res, result, 'Sales by employee report generated successfully');
  } catch (error) {
    return next(error);
  }
};

export const getSalesByPayment = async (req, res, next) => {
  try {
    const result = await service.getSalesByPaymentMethodReport(req.query, req.user);
    return sendSuccess(res, result, 'Sales by payment method report generated successfully');
  } catch (error) {
    return next(error);
  }
};
