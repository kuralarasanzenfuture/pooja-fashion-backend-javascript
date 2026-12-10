import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as poService from './purchaseOrder.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { purchase_orders, meta } = await poService.getPurchaseOrders(req.query, req.user);
    return sendSuccess(res, purchase_orders, 'Purchase orders retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await poService.getPurchaseOrderStats(req.query, req.user);
    return sendSuccess(res, stats, 'Purchase order statistics retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getBySupplier = async (req, res, next) => {
  try {
    const orders = await poService.getPurchaseOrdersBySupplier(
      req.params.supplierId,
      req.query,
      req.user
    );
    return sendSuccess(res, orders, 'Supplier purchase orders retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const order = await poService.getPurchaseOrderById(req.params.id, req.user);
    return sendSuccess(res, order, 'Purchase order retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await poService.createPurchaseOrder(req.body, req.user, req);
    return sendCreated(res, created, 'Purchase order created successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await poService.updatePurchaseOrder(req.params.id, req.body, req.user, req);
    return sendSuccess(res, updated, 'Purchase order updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const send = async (req, res, next) => {
  try {
    const updated = await poService.sendPurchaseOrder(req.params.id, req.user, req);
    return sendSuccess(res, updated, 'Purchase order marked as sent successfully');
  } catch (err) {
    return next(err);
  }
};

export const approve = async (req, res, next) => {
  try {
    const updated = await poService.approvePurchaseOrder(req.params.id, req.user, req);
    return sendSuccess(res, updated, 'Purchase order approved successfully');
  } catch (err) {
    return next(err);
  }
};

export const cancel = async (req, res, next) => {
  try {
    const updated = await poService.cancelPurchaseOrder(req.params.id, req.user, req);
    return sendSuccess(res, updated, 'Purchase order cancelled successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await poService.deletePurchaseOrder(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Purchase order deleted successfully');
  } catch (err) {
    return next(err);
  }
};
