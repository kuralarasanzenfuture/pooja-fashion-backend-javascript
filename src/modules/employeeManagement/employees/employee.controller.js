import * as employeeService from './employee.service.js';
import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';

const buildContext = (req) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
  method: req.method,
  endpoint: req.originalUrl,
});

export const getAll = async (req, res, next) => {
  try {
    const result = await employeeService.getEmployees(req.query, req.user);
    return sendSuccess(res, result.employees, 'Employees fetched successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const employees = await employeeService.getAllEmployees(req.query, req.user);
    return sendSuccess(res, employees, 'All employees fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await employeeService.getEmployeeStats(req.query, req.user);
    return sendSuccess(res, stats, 'Employee statistics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const checkCode = async (req, res, next) => {
  try {
    const result = await employeeService.checkEmployeeCode(req.query, req.user);
    return sendSuccess(res, result, 'Employee code check completed');
  } catch (error) {
    return next(error);
  }
};

export const getByCode = async (req, res, next) => {
  try {
    const companyId = req.params.companyId || req.query.company_id || req.query.companyId;
    const employee = await employeeService.getEmployeeByCode(
      companyId,
      req.params.employeeCode,
      req.user
    );
    return sendSuccess(res, employee, 'Employee fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getSummary = async (req, res, next) => {
  try {
    const revealSensitive =
      req.query.reveal === 'true' || req.query.include_sensitive === 'true';
    const summary = await employeeService.getEmployeeSummaryById(req.params.id, req.user, {
      revealSensitive,
    });
    return sendSuccess(res, summary, 'Employee summary fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getById = async (req, res, next) => {
  try {
    const employee = await employeeService.getEmployeeById(req.params.id, req.user);
    return sendSuccess(res, employee, 'Employee fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await employeeService.createEmployee(
      req.body,
      req.user,
      buildContext(req),
      req.uploadedEmployeePhoto || null
    );
    return sendCreated(res, created, 'Employee created successfully');
  } catch (error) {
    return next(error);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await employeeService.updateEmployee(
      req.params.id,
      req.body,
      req.user,
      buildContext(req),
      req.uploadedEmployeePhoto || null
    );
    return sendSuccess(res, updated, 'Employee updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const uploadPhoto = async (req, res, next) => {
  try {
    const updated = await employeeService.uploadEmployeePhoto(
      req.params.id,
      req.uploadedEmployeePhoto || null,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Employee profile photo uploaded successfully');
  } catch (error) {
    return next(error);
  }
};

export const deletePhoto = async (req, res, next) => {
  try {
    const updated = await employeeService.deleteEmployeePhoto(
      req.params.id,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Employee profile photo removed successfully');
  } catch (error) {
    return next(error);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await employeeService.updateEmployeeStatus(
      req.params.id,
      req.body,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Employee status updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const remove = async (req, res, next) => {
  try {
    await employeeService.deleteEmployee(req.params.id, req.user, buildContext(req));
    return sendSuccess(res, null, 'Employee deleted successfully');
  } catch (error) {
    return next(error);
  }
};
