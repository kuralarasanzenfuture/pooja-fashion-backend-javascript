import * as userSecurityService from './userSecurity.service.js';
import { sendSuccess } from '../../../shared/utils/response.js';

export const getUserSessions = async (req, res, next) => {
  try {
    const { sessions, meta } = await userSecurityService.listUserSessions(req.query, req.user);
    return sendSuccess(res, sessions, 'User sessions retrieved successfully', 200, meta);
  } catch (error) {
    return next(error);
  }
};

export const revokeUserSession = async (req, res, next) => {
  try {
    const result = await userSecurityService.revokeSession(req.params.sessionId, req.user, req);
    return sendSuccess(res, result, 'Session revoked successfully');
  } catch (error) {
    return next(error);
  }
};

export const revokeAllUserSessions = async (req, res, next) => {
  try {
    const result = await userSecurityService.revokeAllSessionsForUser(req.params.id, req.user, req);
    return sendSuccess(res, result, 'All active sessions revoked for user');
  } catch (error) {
    return next(error);
  }
};

export const getLoginHistory = async (req, res, next) => {
  try {
    const { history, meta } = await userSecurityService.listLoginHistory(req.query, req.user);
    return sendSuccess(res, history, 'Login history retrieved successfully', 200, meta);
  } catch (error) {
    return next(error);
  }
};

export const getPasswordHistory = async (req, res, next) => {
  try {
    const { history, meta } = await userSecurityService.listPasswordHistory(req.query, req.user);
    return sendSuccess(res, history, 'Password history retrieved successfully', 200, meta);
  } catch (error) {
    return next(error);
  }
};

export const toggleForcePasswordChange = async (req, res, next) => {
  try {
    const updated = await userSecurityService.setForcePasswordChange(
      req.params.id,
      req.body.must_change_password,
      req.user,
      req
    );
    return sendSuccess(
      res,
      updated,
      updated?.must_change_password
        ? 'User flagged for password change on next login'
        : 'Password change requirement cleared'
    );
  } catch (error) {
    return next(error);
  }
};

export default {
  getUserSessions,
  revokeUserSession,
  revokeAllUserSessions,
  getLoginHistory,
  getPasswordHistory,
  toggleForcePasswordChange,
};
