import * as service from './employeeSalaryHistory.service.js';
import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';

const buildContext = (req) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
  method: req.method,
  endpoint: req.originalUrl,
});

export const getAll = async (req, res, next) => {
  try {
    const result = await service.getSalaryHistory(req.query, req.user);
    return sendSuccess(
      res,
      result.salary_history,
      'Employee salary history fetched successfully',
      200,
      result.meta
    );
  } catch (error) {
    return next(error);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const data = await service.getAllSalaryHistory(req.query, req.user);
    return sendSuccess(res, data, 'All employee salary history records fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await service.getSalaryStats(req.query, req.user);
    return sendSuccess(res, stats, 'Employee salary statistics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getByEmployee = async (req, res, next) => {
  try {
    const data = await service.getSalaryHistoryByEmployee(req.params.employeeId, req.user);
    return sendSuccess(res, data, 'Employee salary history fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getCurrentByEmployee = async (req, res, next) => {
  try {
    const data = await service.getCurrentSalaryByEmployee(req.params.employeeId, req.user);
    return sendSuccess(res, data, 'Current employee salary fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getById = async (req, res, next) => {
  try {
    const data = await service.getSalaryHistoryById(req.params.id, req.user);
    return sendSuccess(res, data, 'Employee salary record fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await service.createSalaryHistory(req.body, req.user, buildContext(req));
    return sendCreated(res, created, 'Employee salary revision created successfully');
  } catch (error) {
    return next(error);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await service.updateSalaryHistory(
      req.params.id,
      req.body,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Employee salary record updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const remove = async (req, res, next) => {
  try {
    await service.deleteSalaryHistory(req.params.id, req.user, buildContext(req));
    return sendSuccess(res, null, 'Employee salary record deleted successfully');
  } catch (error) {
    return next(error);
  }
};
