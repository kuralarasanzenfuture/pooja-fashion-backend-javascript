import * as service from './employeeDocument.service.js';
import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';

const buildContext = (req) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
  method: req.method,
  endpoint: req.originalUrl,
});

export const getDocumentTypes = async (req, res, next) => {
  try {
    return sendSuccess(
      res,
      service.getDocumentTypesCatalog(),
      'Suggested employee document types fetched successfully'
    );
  } catch (error) {
    return next(error);
  }
};

export const getAll = async (req, res, next) => {
  try {
    const result = await service.getEmployeeDocuments(req.query, req.user);
    return sendSuccess(
      res,
      result.documents,
      'Employee documents fetched successfully',
      200,
      result.meta
    );
  } catch (error) {
    return next(error);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const data = await service.getAllEmployeeDocuments(req.query, req.user);
    return sendSuccess(res, data, 'All employee documents fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getByEmployee = async (req, res, next) => {
  try {
    const data = await service.getEmployeeDocumentsByEmployee(
      req.params.employeeId,
      req.query,
      req.user
    );
    return sendSuccess(res, data, 'Employee documents fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getById = async (req, res, next) => {
  try {
    const data = await service.getEmployeeDocumentById(req.params.id, req.query, req.user);
    return sendSuccess(res, data, 'Employee document fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await service.createEmployeeDocument(
      req.body,
      req.user,
      buildContext(req),
      req.uploadedEmployeeFile || null
    );
    return sendCreated(res, created, 'Employee document uploaded successfully');
  } catch (error) {
    return next(error);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await service.updateEmployeeDocument(
      req.params.id,
      req.body,
      req.user,
      buildContext(req),
      req.uploadedEmployeeFile || null
    );
    return sendSuccess(res, updated, 'Employee document updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const verify = async (req, res, next) => {
  try {
    const updated = await service.verifyEmployeeDocument(
      req.params.id,
      req.body,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Employee document verification status updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const remove = async (req, res, next) => {
  try {
    await service.deleteEmployeeDocument(req.params.id, req.user, buildContext(req));
    return sendSuccess(res, null, 'Employee document deleted successfully');
  } catch (error) {
    return next(error);
  }
};
