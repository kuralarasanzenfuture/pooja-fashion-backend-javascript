import * as service from './userPermission.service.js';
import { sendSuccess } from '../../../shared/utils/response.js';

const buildContext = (req) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
  method: req.method,
  endpoint: req.originalUrl,
});

export const getMyPermissions = async (req, res, next) => {
  try {
    const data = await service.getMyPermissions(req.user, req.query);
    return sendSuccess(res, data, 'Effective user permissions fetched successfully');
  } catch (error) {
    return next(error);
  }
};

export const getMyPermissionsTree = async (req, res, next) => {
  try {
    const result = await service.getMyPermissionsTree(req.user, req.query);
    return sendSuccess(res, result.tree, 'Effective user permission tree fetched successfully', 200, {
      user: result.user,
      count: result.tree.length,
    });
  } catch (error) {
    return next(error);
  }
};

export const setUserPermissions = async (req, res, next) => {
  try {
    const result = await service.bulkUpsertUserPermissions(req.body, req.user, buildContext(req));
    return sendSuccess(res, result, 'User permissions updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const getUserPermissions = async (req, res, next) => {
  try {
    const result = await service.getUserPermissions(req.params.userId, req.query, req.user);
    return sendSuccess(res, result.permissions, 'User permissions fetched successfully', 200, {
      user: result.user,
      allowed_codes: result.allowed_codes,
      permissions_map: result.permissions_map,
      count: result.permissions.length,
    });
  } catch (error) {
    return next(error);
  }
};

export const getTreeUserPermissions = async (req, res, next) => {
  try {
    const result = await service.getUserPermissionsTree(req.params.userId, req.query, req.user);
    return sendSuccess(res, result.tree, 'User permission tree fetched successfully', 200, {
      user: result.user,
      count: result.tree.length,
    });
  } catch (error) {
    return next(error);
  }
};

export const setSingleUserPermission = async (req, res, next) => {
  try {
    const result = await service.setSingleUserPermission(
      req.params.userId,
      req.params.actionId,
      req.body,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, result, 'User action permission updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const deleteSingleUserOverride = async (req, res, next) => {
  try {
    const result = await service.setSingleUserPermission(
      req.params.userId,
      req.params.actionId,
      { ...req.query, is_allowed: null },
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, result, 'User action override removed; reverted to role default');
  } catch (error) {
    return next(error);
  }
};

export const clearAllUserOverrides = async (req, res, next) => {
  try {
    const result = await service.resetUserPermissionOverrides(
      req.params.userId,
      req.query,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, result, 'All user permission overrides cleared successfully');
  } catch (error) {
    return next(error);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await service.getUserPermissionStats(req.query, req.user);
    return sendSuccess(res, stats, 'User permission statistics fetched successfully');
  } catch (error) {
    return next(error);
  }
};
