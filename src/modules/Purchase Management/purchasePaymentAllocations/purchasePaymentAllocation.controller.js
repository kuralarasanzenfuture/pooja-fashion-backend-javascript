import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as allocService from './purchasePaymentAllocation.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { allocations, meta } = await allocService.getAllocations(req.query, req.user);
    return sendSuccess(
      res,
      allocations,
      'Purchase payment allocations retrieved successfully',
      200,
      meta
    );
  } catch (err) {
    return next(err);
  }
};

export const getByPayment = async (req, res, next) => {
  try {
    const rows = await allocService.getAllocationsByPayment(
      req.params.paymentId,
      req.query,
      req.user
    );
    return sendSuccess(res, rows, 'Payment allocations retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getByInvoice = async (req, res, next) => {
  try {
    const rows = await allocService.getAllocationsByInvoice(
      req.params.invoiceId,
      req.query,
      req.user
    );
    return sendSuccess(res, rows, 'Invoice payment allocations retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const row = await allocService.getAllocationById(req.params.id, req.user);
    return sendSuccess(res, row, 'Purchase payment allocation retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await allocService.createAllocation(req.body, req.user, req);
    return sendCreated(res, created, 'Payment allocated to purchase invoice successfully');
  } catch (err) {
    return next(err);
  }
};

export const bulkCreate = async (req, res, next) => {
  try {
    const created = await allocService.bulkAllocate(req.body, req.user, req);
    return sendCreated(res, created, 'Payment allocated to purchase invoices successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await allocService.deleteAllocation(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Purchase payment allocation released successfully');
  } catch (err) {
    return next(err);
  }
};
