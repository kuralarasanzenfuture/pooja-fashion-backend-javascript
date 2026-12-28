import * as service from './rolePermission.service.js';
import { sendSuccess } from '../../../shared/utils/response.js';

const buildContext = (req) => ({
  ipAddress: req.ip,
  userAgent: req.get('user-agent'),
  method: req.method,
  endpoint: req.originalUrl,
});

export const setRolePermissions = async (req, res, next) => {
  try {
    const result = await service.bulkUpsertRolePermissions(req.body, req.user, buildContext(req));
    return sendSuccess(res, result, 'Role permissions updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const getRolePermissions = async (req, res, next) => {
  try {
    const result = await service.getRolePermissions(req.params.roleId, req.query, req.user);
    return sendSuccess(res, result.permissions, 'Role permissions fetched successfully', 200, {
      role: result.role,
      count: result.permissions.length,
    });
  } catch (error) {
    return next(error);
  }
};

export const getTreeRolePermissions = async (req, res, next) => {
  try {
    const result = await service.getRolePermissionsTree(req.params.roleId, req.query, req.user);
    return sendSuccess(res, result.tree, 'Role permission tree fetched successfully', 200, {
      role: result.role,
      count: result.tree.length,
    });
  } catch (error) {
    return next(error);
  }
};

export const setSingleRolePermission = async (req, res, next) => {
  try {
    const result = await service.setSingleRolePermission(
      req.params.roleId,
      req.params.actionId,
      req.body,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, result, 'Role action permission updated successfully');
  } catch (error) {
    return next(error);
  }
};

export const copyPermissions = async (req, res, next) => {
  try {
    const result = await service.copyRolePermissions(req.body, req.user, buildContext(req));
    return sendSuccess(res, result, 'Role permissions copied successfully');
  } catch (error) {
    return next(error);
  }
};

export const applyPreset = async (req, res, next) => {
  try {
    const result = await service.applyPresetToRole(
      req.params.roleId,
      req.body,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, result, 'Role permission preset applied successfully');
  } catch (error) {
    return next(error);
  }
};

export const deleteSingleRolePermission = async (req, res, next) => {
  try {
    const result = await service.deleteSingleRolePermission(
      req.params.roleId,
      req.params.actionId,
      req.user,
      buildContext(req)
    );
    return sendSuccess(res, result, 'Role action permission removed successfully');
  } catch (error) {
    return next(error);
  }
};

export const getStats = async (req, res, next) => {
  try {
    const stats = await service.getRolePermissionStats(req.query, req.user);
    return sendSuccess(res, stats, 'Role permission statistics fetched successfully');
  } catch (error) {
    return next(error);
  }
};
