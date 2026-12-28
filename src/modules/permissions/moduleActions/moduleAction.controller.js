import * as service from './moduleAction.service.js';
import { sendSuccess, sendCreated } from '../../../shared/utils/response.js';

const buildContext = (req) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
  method: req.method,
  endpoint: req.originalUrl,
});

export const getAll = async (req, res, next) => {
  try {
    const result = await service.getModuleActions(req.query);
    return sendSuccess(
      res,
      result.actions,
      'Module actions fetched successfully',
      200,
      result.meta
    );
  } catch (error) {
    return next(error);
  }
};

export const getAllUnpaginated = async (req, res, next) => {
  try {
    const data = await service.getAllModuleActions(req.query);
    return sendSuccess(res, data, 'All module actions fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getTree = async (req, res, next) => {
  try {
    const data = await service.getModuleActionsTree(req.query);
    return sendSuccess(res, data, 'Module actions tree fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getFlat = async (req, res, next) => {
  try {
    const data = await service.getModuleActionsFlat(req.query);
    return sendSuccess(res, data, 'Flat module actions fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await service.getModuleActionStats();
    return sendSuccess(res, stats, 'Module action statistics fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getByModule = async (req, res, next) => {
  try {
    const data = await service.getActionsByModule(req.params.moduleId);
    return sendSuccess(res, data, 'Module actions fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getById = async (req, res, next) => {
  try {
    const data = await service.getModuleActionById(req.params.id);
    return sendSuccess(res, data, 'Module action fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const create = async (req, res, next) => {
  try {
    const created = await service.createModuleAction(req.body, req.user, buildContext(req));
    return sendCreated(res, created, 'Module action created successfully');
  } catch (error) {
    return next(error);
  }
};

export const createBulk = async (req, res, next) => {
  try {
    const created = await service.bulkCreateModuleActions(req.body, req.user, buildContext(req));
    return sendCreated(res, created, 'Module actions saved successfully');
  } catch (error) {
    return next(error);
  }
};

export const update = async (req, res, next) => {
  try {
    const updated = await service.updateModuleAction(
      req.params.id,
      req.body,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Module action updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const updateStatus = async (req, res, next) => {
  try {
    const updated = await service.updateModuleActionStatus(
      req.params.id,
      req.body,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, updated, 'Module action status updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const remove = async (req, res, next) => {
  try {
    const result = await service.deleteModuleAction(req.params.id, req.user, buildContext(req));
    return sendSuccess(res, result, 'Module action deleted successfully');
  } catch (error) {
    return next(error);
  }
};
