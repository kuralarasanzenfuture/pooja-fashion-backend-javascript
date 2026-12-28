import { Router } from 'express';
import {
  getUserSessions,
  revokeUserSession,
  revokeAllUserSessions,
  getLoginHistory,
  getPasswordHistory,
  toggleForcePasswordChange,
} from './userSecurity.controller.js';
import { validate } from '../../../middlewares/validation.middleware.js';
import { verifyToken, requireRoles } from '../../../middlewares/auth.middleware.js';
import {
  getSessionsQuerySchema,
  sessionIdParamSchema,
  getLoginHistoryQuerySchema,
  getPasswordHistoryQuerySchema,
  forcePasswordChangeSchema,
} from './userSecurity.validation.js';
import { userIdParamSchema } from '../user.validation.js';

const securityAdminGuard = requireRoles('admin', 'superadmin', 'company_admin');

export const userSessionsRoutes = Router();
userSessionsRoutes.get(
  '/',
  verifyToken,
  securityAdminGuard,
  validate(getSessionsQuerySchema, 'query'),
  getUserSessions
);
userSessionsRoutes.delete(
  '/:sessionId',
  verifyToken,
  securityAdminGuard,
  validate(sessionIdParamSchema, 'params'),
  revokeUserSession
);
userSessionsRoutes.post(
  '/:sessionId/revoke',
  verifyToken,
  securityAdminGuard,
  validate(sessionIdParamSchema, 'params'),
  revokeUserSession
);
userSessionsRoutes.post(
  '/user/:id/revoke-all',
  verifyToken,
  securityAdminGuard,
  validate(userIdParamSchema, 'params'),
  revokeAllUserSessions
);

export const loginHistoryRoutes = Router();
loginHistoryRoutes.get(
  '/',
  verifyToken,
  securityAdminGuard,
  validate(getLoginHistoryQuerySchema, 'query'),
  getLoginHistory
);

export const passwordHistoryRoutes = Router();
passwordHistoryRoutes.get(
  '/',
  verifyToken,
  securityAdminGuard,
  validate(getPasswordHistoryQuerySchema, 'query'),
  getPasswordHistory
);
passwordHistoryRoutes.patch(
  '/user/:id/force-change',
  verifyToken,
  securityAdminGuard,
  validate(userIdParamSchema, 'params'),
  validate(forcePasswordChangeSchema, 'body'),
  toggleForcePasswordChange
);

export default {
  userSessionsRoutes,
  loginHistoryRoutes,
  passwordHistoryRoutes,
};
