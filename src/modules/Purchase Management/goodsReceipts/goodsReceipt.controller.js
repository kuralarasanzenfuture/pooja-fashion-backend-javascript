import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as grnService from './goodsReceipt.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { goods_receipts, meta } = await grnService.getGoodsReceipts(req.query, req.user);
    return sendSuccess(res, goods_receipts, 'Goods receipts retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getByPoId = async (req, res, next) => {
  try {
    const list = await grnService.getGoodsReceiptsByPoId(
      req.params.purchaseOrderId,
      req.query,
      req.user
    );
    return sendSuccess(res, list, 'Purchase order goods receipts retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const grn = await grnService.getGoodsReceiptById(req.params.id, req.user);
    return sendSuccess(res, grn, 'Goods receipt retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await grnService.createGoodsReceipt(req.body, req.user, req);
    return sendCreated(res, created, 'Goods receipt created successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await grnService.updateGoodsReceipt(req.params.id, req.body, req.user, req);
    return sendSuccess(res, updated, 'Goods receipt updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const post = async (req, res, next) => {
  try {
    const posted = await grnService.postGoodsReceipt(req.params.id, req.user, req);
    return sendSuccess(res, posted, 'Goods receipt posted to inventory successfully');
  } catch (err) {
    return next(err);
  }
};

export const cancel = async (req, res, next) => {
  try {
    const cancelled = await grnService.cancelGoodsReceipt(req.params.id, req.user, req);
    return sendSuccess(res, cancelled, 'Goods receipt cancelled successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await grnService.deleteGoodsReceipt(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Goods receipt deleted successfully');
  } catch (err) {
    return next(err);
  }
};
