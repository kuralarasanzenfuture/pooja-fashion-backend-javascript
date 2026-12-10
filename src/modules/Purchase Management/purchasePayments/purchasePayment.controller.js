import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as paymentService from './purchasePayment.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { purchase_payments, meta } = await paymentService.getPurchasePayments(
      req.query,
      req.user
    );
    return sendSuccess(res, purchase_payments, 'Purchase payments retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await paymentService.getPurchasePaymentStats(req.query, req.user);
    return sendSuccess(res, stats, 'Purchase payment statistics retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getBySupplier = async (req, res, next) => {
  try {
    const rows = await paymentService.getPurchasePaymentsBySupplier(
      req.params.supplierId,
      req.query,
      req.user
    );
    return sendSuccess(res, rows, 'Supplier purchase payments retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getAllocations = async (req, res, next) => {
  try {
    const allocations = await paymentService.getPurchasePaymentAllocations(
      req.params.id,
      req.user
    );
    return sendSuccess(res, allocations, 'Payment allocations retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const payment = await paymentService.getPurchasePaymentById(req.params.id, req.user);
    return sendSuccess(res, payment, 'Purchase payment retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await paymentService.createPurchasePayment(req.body, req.user, req);
    return sendCreated(res, created, 'Purchase payment created successfully');
  } catch (err) {
    return next(err);
  }
};

export const post = async (req, res, next) => {
  try {
    const posted = await paymentService.postPurchasePayment(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, posted, 'Purchase payment posted successfully');
  } catch (err) {
    return next(err);
  }
};

export const cancel = async (req, res, next) => {
  try {
    const cancelled = await paymentService.cancelPurchasePayment(req.params.id, req.user, req);
    return sendSuccess(res, cancelled, 'Purchase payment cancelled successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await paymentService.deletePurchasePayment(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Purchase payment deleted successfully');
  } catch (err) {
    return next(err);
  }
};
