import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as txService from './supplierTransaction.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { transactions, meta } = await txService.getSupplierTransactions(req.query, req.user);
    return sendSuccess(
      res,
      transactions,
      'Supplier ledger transactions retrieved successfully',
      200,
      meta
    );
  } catch (err) {
    return next(err);
  }
};

export const getOutstandingReport = async (req, res, next) => {
  try {
    const { report, meta } = await txService.getOutstandingReport(req.query, req.user);
    return sendSuccess(
      res,
      report,
      'Supplier outstanding payable report retrieved successfully',
      200,
      meta
    );
  } catch (err) {
    return next(err);
  }
};

export const getSupplierBalance = async (req, res, next) => {
  try {
    const summary = await txService.getSupplierBalance(
      req.params.supplierId,
      req.query,
      req.user
    );
    return sendSuccess(res, summary, 'Supplier balance retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getStatement = async (req, res, next) => {
  try {
    const statement = await txService.getSupplierStatement(
      req.params.supplierId,
      req.query,
      req.user
    );
    return sendSuccess(res, statement, 'Supplier statement retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const tx = await txService.getSupplierTransactionById(req.params.id, req.user);
    return sendSuccess(res, tx, 'Supplier transaction retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await txService.createSupplierTransaction(req.body, req.user, req);
    return sendCreated(res, created, 'Supplier ledger transaction posted successfully');
  } catch (err) {
    return next(err);
  }
};

export const recordPayment = async (req, res, next) => {
  try {
    const result = await txService.recordSupplierPayment(req.body, req.user, req);
    return sendCreated(res, result, 'Supplier payment recorded successfully');
  } catch (err) {
    return next(err);
  }
};

export const reverse = async (req, res, next) => {
  try {
    const reversal = await txService.reverseSupplierTransaction(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendCreated(res, reversal, 'Supplier transaction reversed successfully');
  } catch (err) {
    return next(err);
  }
};

