import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';
import * as supplierBankService from './supplierBankAccount.service.js';

export const getAll = async (req, res, next) => {
  try {
    const { bank_accounts, meta } = await supplierBankService.getSupplierBankAccounts(
      req.query,
      req.user
    );
    return sendSuccess(
      res,
      bank_accounts,
      'Supplier bank accounts retrieved successfully',
      200,
      meta
    );
  } catch (err) {
    return next(err);
  }
};

export const getBySupplierId = async (req, res, next) => {
  try {
    const accounts = await supplierBankService.getSupplierBankAccountsBySupplierId(
      req.params.supplierId,
      req.query,
      req.user
    );
    return sendSuccess(res, accounts, 'Supplier bank accounts retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const getById = async (req, res, next) => {
  try {
    const account = await supplierBankService.getSupplierBankAccountById(req.params.id, req.user);
    return sendSuccess(res, account, 'Supplier bank account retrieved successfully');
  } catch (err) {
    return next(err);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await supplierBankService.createSupplierBankAccount(req.body, req.user, req);
    return sendCreated(res, created, 'Supplier bank account created successfully');
  } catch (err) {
    return next(err);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await supplierBankService.updateSupplierBankAccount(
      req.params.id,
      req.body,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Supplier bank account updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const setPrimary = async (req, res, next) => {
  try {
    const updated = await supplierBankService.setPrimarySupplierBankAccount(
      req.params.id,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Primary supplier bank account updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await supplierBankService.updateSupplierBankAccountStatus(
      req.params.id,
      req.body.is_active,
      req.user,
      req
    );
    return sendSuccess(res, updated, 'Supplier bank account status updated successfully');
  } catch (err) {
    return next(err);
  }
};

export const remove = async (req, res, next) => {
  try {
    await supplierBankService.deleteSupplierBankAccount(req.params.id, req.user, req);
    return sendSuccess(res, null, 'Supplier bank account deleted successfully');
  } catch (err) {
    return next(err);
  }
};

