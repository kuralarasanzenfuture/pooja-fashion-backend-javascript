import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as allocService from './customerReceiptAllocation.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { allocations, meta } = await allocService.getAllocations(req.query, req.user);
    return sendSuccess(
      res,
      allocations,
      'Customer receipt allocations retrieved successfully',
      200,
      meta
    );
  } catch (err) {
    return next(err);
  }
};

export const getByReceiptId = async (req, res, next) => {
  try {
    const allocations = await allocService.getAllocationsByReceiptId(
      req.params.receiptId,
      req.query,
      req.user
    );
    return sendSuccess(res, allocations, 'Receipt allocations retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getBySalesId = async (req, res, next) => {
  try {
    const allocations = await allocService.getAllocationsBySalesId(
      req.params.salesId,
      req.query,
      req.user
    );
    return sendSuccess(res, allocations, 'Sales invoice allocations retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const allocation = await allocService.getAllocationById(req.params.id, req.user);
    return sendSuccess(res, allocation, 'Receipt allocation retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await allocService.allocateReceipt(req.body, req.user, req);
    return sendCreated(res, created, 'Receipt allocated to invoice successfully');
  } catch (err) {
    return next(err);
  }
};

export const bulkAllocate = async (req, res, next) => {
  try {
    const created = await allocService.allocateReceipt(req.body, req.user, req);
    return sendCreated(res, created, 'Receipt allocated across invoices successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await allocService.deleteAllocation(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Receipt allocation removed successfully');
  } catch (err) {
    return next(err);
  }
};

