import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as customerTransactionService from './customerTransaction.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { transactions, meta } = await customerTransactionService.getCustomerTransactions(
      req.query,
      req.user
    );
    return sendSuccess(
      res,
      transactions,
      'Customer transactions retrieved successfully',
      200,
      meta
    );
  } catch (err) {
    return next(err);
  }
};

export const getOutstandingReport = async (req, res, next) => {
  try {
    const { report, meta } = await customerTransactionService.getOutstandingReport(
      req.query,
      req.user
    );
    return sendSuccess(res, report, 'Customer outstanding report retrieved successfully', 200, meta);
  } catch (err) {
    return next(err);
  }
};

export const getCustomerBalance = async (req, res, next) => {
  try {
    const balance = await customerTransactionService.getCustomerBalance(
      req.params.customerId,
      req.query,
      req.user
    );
    return sendSuccess(res, balance, 'Customer balance retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getStatement = async (req, res, next) => {
  try {
    const statement = await customerTransactionService.getCustomerStatement(
      req.params.customerId,
      req.query,
      req.user
    );
    return sendSuccess(res, statement, 'Customer ledger statement retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const tx = await customerTransactionService.getCustomerTransactionById(req.params.id, req.user);
    return sendSuccess(res, tx, 'Customer transaction retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await customerTransactionService.createCustomerTransaction(
      req.body,
      req.user,
      req
    );
    return sendCreated(res, created, 'Customer transaction posted successfully');
  } catch (err) {
    return next(err);
  }
};

export const reverse = async (req, res, next) => {
  try {
    const reversal = await customerTransactionService.reverseCustomerTransaction(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendCreated(res, reversal, 'Customer transaction reversed successfully');
  } catch (err) {
    return next(err);
  }
};

