import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as receiptService from './customerReceipt.service.js';
import * as allocService from '../customerReceiptAllocations/customerReceiptAllocation.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { receipts, meta } = await receiptService.getCustomerReceipts(req.query, req.user);
    return sendSuccess(res, receipts, 'Customer receipts retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await receiptService.getCustomerReceiptStats(req.query, req.user);
    return sendSuccess(res, stats, 'Customer receipt statistics retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getByCustomerId = async (req, res, next) => {
  try {
    const receipts = await receiptService.getCustomerReceiptsByCustomerId(
      req.params.customerId,
      req.query,
      req.user
    );
    return sendSuccess(res, receipts, 'Customer receipts retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const receipt = await receiptService.getCustomerReceiptById(req.params.id, req.user);
    return sendSuccess(res, receipt, 'Customer receipt retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getAllocations = async (req, res, next) => {
  try {
    const allocations = await allocService.getAllocationsByReceiptId(
      req.params.id,
      req.query,
      req.user
    );
    return sendSuccess(res, allocations, 'Receipt allocations retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await receiptService.createCustomerReceipt(req.body, req.user, req);
    return sendCreated(res, created, 'Customer receipt recorded successfully');
  } catch (err) {
    return next(err);
  }
};

export const postReceipt = async (req, res, next) => {
  try {
    const posted = await receiptService.postCustomerReceipt(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, posted, 'Customer receipt posted to ledger successfully');
  } catch (err) {
    return next(err);
  }
};

export const cancelReceipt = async (req, res, next) => {
  try {
    const cancelled = await receiptService.cancelCustomerReceipt(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, cancelled, 'Customer receipt cancelled and reversed successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await receiptService.deleteCustomerReceipt(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Draft customer receipt deleted successfully');
  } catch (err) {
    return next(err);
  }
};

