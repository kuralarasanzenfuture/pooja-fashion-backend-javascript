import * as service from './employeeBankAccount.service.js';
import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';

const buildContext = (req) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
  method: req.method,
  endpoint: req.originalUrl,
});

export const getAll = async (req, res, next) => {
  try {
    const result = await service.getEmployeeBankAccounts(req.query, req.user);
    return sendSuccess(
      res,
      result.bank_accounts,
      'Employee bank accounts fetched successfully',
      200,
      result.meta
    );
  } catch (error) {
    return next(error);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const data = await service.getAllEmployeeBankAccounts(req.query, req.user);
    return sendSuccess(res, data, 'All employee bank accounts fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getByEmployee = async (req, res, next) => {
  try {
    const data = await service.getEmployeeBankAccountsByEmployee(
      req.params.employeeId,
      req.query,
      req.user
    );
    return sendSuccess(res, data, 'Employee bank accounts fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getById = async (req, res, next) => {
  try {
    const data = await service.getEmployeeBankAccountById(req.params.id, req.query, req.user);
    return sendSuccess(res, data, 'Employee bank account fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await service.createEmployeeBankAccount(req.body, req.user, buildContext(req));
    return sendCreated(res, created, 'Employee bank account created successfully');
  } catch (error) {
    return next(error);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await service.updateEmployeeBankAccount(
      req.params.id,
      req.body,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Employee bank account updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const setPrimary = async (req, res, next) => {
  try {
    const updated = await service.setPrimaryEmployeeBankAccount(
      req.params.id,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Primary employee bank account updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await service.updateEmployeeBankAccountStatus(
      req.params.id,
      req.body.is_active,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Employee bank account status updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const remove = async (req, res, next) => {
  try {
    await service.deleteEmployeeBankAccount(req.params.id, req.user, buildContext(req));
    return sendSuccess(res, null, 'Employee bank account deleted successfully');
  } catch (error) {
    return next(error);
  }
};
