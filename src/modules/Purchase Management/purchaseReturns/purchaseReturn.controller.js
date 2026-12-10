import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as retService from './purchaseReturn.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { purchase_returns, meta } = await retService.getPurchaseReturns(req.query, req.user);
    return sendSuccess(res, purchase_returns, 'Purchase returns retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getByInvoice = async (req, res, next) => {
  try {
    const returns = await retService.getPurchaseReturnsByInvoice(
      req.params.invoiceId,
      req.query,
      req.user
    );
    return sendSuccess(res, returns, 'Invoice purchase returns retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const ret = await retService.getPurchaseReturnById(req.params.id, req.user);
    return sendSuccess(res, ret, 'Purchase return retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await retService.createPurchaseReturn(req.body, req.user, req);
    return sendCreated(res, created, 'Purchase return created successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await retService.updatePurchaseReturn(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Purchase return updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const post = async (req, res, next) => {
  try {
    const posted = await retService.postPurchaseReturn(req.params.id, req.body, req.user, req);
    return sendSuccess(res, posted, 'Purchase return posted successfully');
  } catch (err) {
    return next(err);
  }
};

export const cancel = async (req, res, next) => {
  try {
    const cancelled = await retService.cancelPurchaseReturn(req.params.id, req.user, req);
    return sendSuccess(res, cancelled, 'Purchase return cancelled successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await retService.deletePurchaseReturn(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Purchase return deleted successfully');
  } catch (err) {
    return next(err);
  }
};
