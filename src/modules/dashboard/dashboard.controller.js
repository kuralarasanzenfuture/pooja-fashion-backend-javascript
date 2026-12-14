import { sendSuccess } from '../../shared/utils/response.js';
import * as dashboardService from './dashboard.service.js';

export const getOverview = async (req, res, next) => {
  try {
    const overview = await dashboardService.getDashboardOverview(req.query, req.user);
    return sendSuccess(res, overview, 'Dashboard overview retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getSummary = async (req, res, next) => {
  try {
    const summary = await dashboardService.getDashboardSummary(req.query, req.user);
    return sendSuccess(res, summary, 'Dashboard sales KPIs retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getDailySalesTrend = async (req, res, next) => {
  try {
    const chart = await dashboardService.getDailySalesTrend(req.query, req.user);
    return sendSuccess(res, chart, 'Daily sales trend chart retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getMonthlySalesComparison = async (req, res, next) => {
  try {
    const chart = await dashboardService.getMonthlySalesComparison(req.query, req.user);
    return sendSuccess(res, chart, 'Monthly sales comparison chart retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getSalesByPaymentMethod = async (req, res, next) => {
  try {
    const chart = await dashboardService.getSalesByPaymentMethod(req.query, req.user);
    return sendSuccess(res, chart, 'Sales by payment method chart retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getSalesByCategory = async (req, res, next) => {
  try {
    const chart = await dashboardService.getSalesByCategory(req.query, req.user);
    return sendSuccess(res, chart, 'Sales by category chart retrieved successfully');
  } catch (err) {
    return next(err);
  }
};
