import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as transferService from './stockTransfer.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { transfers, meta } = await transferService.getStockTransfers(req.query, req.user);
    return sendSuccess(res, transfers, 'Stock transfers retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const transfer = await transferService.getStockTransferById(req.params.id, req.user);
    return sendSuccess(res, transfer, 'Stock transfer retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await transferService.createStockTransfer(req.body, req.user, req);
    return sendCreated(res, created, 'Stock transfer created successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await transferService.updateStockTransfer(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Stock transfer updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const ship = async (req, res, next) => {
  try {
    const shipped = await transferService.shipStockTransfer(req.params.id, req.user, req);
    return sendSuccess(res, shipped, 'Stock transfer shipped successfully');
  } catch (err) {
    return next(err);
  }
};

export const receive = async (req, res, next) => {
  try {
    const received = await transferService.receiveStockTransfer(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, received, 'Stock transfer received successfully');
  } catch (err) {
    return next(err);
  }
};

export const cancel = async (req, res, next) => {
  try {
    const cancelled = await transferService.cancelStockTransfer(req.params.id, req.user, req);
    return sendSuccess(res, cancelled, 'Stock transfer cancelled successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await transferService.deleteStockTransfer(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Stock transfer deleted successfully');
  } catch (err) {
    return next(err);
  }
};
