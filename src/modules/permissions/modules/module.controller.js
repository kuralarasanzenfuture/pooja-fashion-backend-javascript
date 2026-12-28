import * as service from './module.service.js';
import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';

const buildContext = (req) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
  method: req.method,
  endpoint: req.originalUrl,
});

export const getAll = async (req, res, next) => {
  try {
    const result = await service.getModules(req.query);
    return sendSuccess(res, result.modules, 'Modules fetched successfully', 200, result.meta);
  } catch (error) {
    return next(error);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const data = await service.getAllModules(req.query);
    return sendSuccess(res, data, 'All modules fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getTree = async (req, res, next) => {
  try {
    const data = await service.getModuleTree(req.query);
    return sendSuccess(res, data, 'Module tree fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await service.getModuleStats();
    return sendSuccess(res, stats, 'Module statistics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const checkCode = async (req, res, next) => {
  try {
    const data = await service.checkModuleCode(req.query.code, req.query.exclude_id);
    return sendSuccess(res, data, 'Module code availability checked successfully');
  } catch (error) {
    return next(error);
  }
};

export const getById = async (req, res, next) => {
  try {
    const data = await service.getModuleById(req.params.id);
    return sendSuccess(res, data, 'Module fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await service.createModule(req.body, req.user, buildContext(req));
    return sendCreated(res, created, 'Module created successfully');
  } catch (error) {
    return next(error);
  }
};

export const seedDefaults = async (req, res, next) => {
  try {
    const summary = await service.seedDefaultModules(req.user, buildContext(req));
    return sendCreated(res, summary, 'Default ERP modules and actions synced successfully');
  } catch (error) {
    return next(error);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await service.updateModule(req.params.id, req.body, req.user, buildContext(req));
    return sendSuccess(res, updated, 'Module updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await service.updateModuleStatus(
      req.params.id,
      req.body,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Module status updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const remove = async (req, res, next) => {
  try {
    const result = await service.deleteModule(req.params.id, req.user, buildContext(req));
    return sendSuccess(res, result, 'Module deleted successfully');
  } catch (error) {
    return next(error);
  }
};
