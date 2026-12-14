import { sendSuccess } from '../../../shared/utils/response.js';
import * as purchaseDashboardService from './purchaseDashboard.service.js';

export const getOverview = async (req, res, next) => {
  try {
    const overview = await purchaseDashboardService.getPurchaseDashboardOverview(req.query, req.user);
    return sendSuccess(res, overview, 'Purchase dashboard overview retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getSummary = async (req, res, next) => {
  try {
    const summary = await purchaseDashboardService.getPurchaseDashboardSummary(req.query, req.user);
    return sendSuccess(res, summary, 'Purchase dashboard summary retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getOverdueInvoices = async (req, res, next) => {
  try {
    const result = await purchaseDashboardService.getOverduePurchaseInvoices(req.query, req.user);
    return sendSuccess(res, result, 'Overdue purchase invoices retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getMostPurchasedProducts = async (req, res, next) => {
  try {
    const result = await purchaseDashboardService.getMostPurchasedProducts(req.query, req.user);
    return sendSuccess(res, result, 'Most frequently purchased products retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getTopSuppliers = async (req, res, next) => {
  try {
    const result = await purchaseDashboardService.getTopSuppliersByPurchaseValue(
      req.query,
      req.user
    );
    return sendSuccess(res, result, 'Top suppliers by purchase value retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getSupplierOutstanding = async (req, res, next) => {
  try {
    const result = await purchaseDashboardService.getSupplierOutstanding(req.query, req.user);
    return sendSuccess(res, result, 'Supplier outstanding balances retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getSupplierAdvances = async (req, res, next) => {
  try {
    const result = await purchaseDashboardService.getSupplierAdvancePayments(req.query, req.user);
    return sendSuccess(res, result, 'Supplier advance payments retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getSupplierPaymentHistory = async (req, res, next) => {
  try {
    const result = await purchaseDashboardService.getSupplierPaymentHistory(req.query, req.user);
    return sendSuccess(res, result, 'Supplier payment history retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getSupplierReturns = async (req, res, next) => {
  try {
    const result = await purchaseDashboardService.getSupplierWiseReturns(req.query, req.user);
    return sendSuccess(res, result, 'Supplier-wise purchase returns retrieved successfully');
  } catch (err) {
    return next(err);
  }
};
