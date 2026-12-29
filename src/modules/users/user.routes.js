import { Router } from 'express';
import {
  checkUsername,
  checkEmail,
  checkAvailability,
  getAll,
  getMyProfile,
  getById,
  create,
  updateMyProfile,
  update,
  changeMyPassword,
  changePassword,
  activateUser,
  deactivateUser,
  blockUser,
  unblockUser,
  updateStatus,
  deleteUser,
} from './user.controller.js';
import { validate } from '../../middlewares/validation.middleware.js';
import { handleUserPhotoUpload } from '../../middlewares/userUpload.middleware.js';
import { verifyToken, adminOnly, requireRoles } from '../../middlewares/auth.middleware.js';
import {
  sensitiveRateLimiter,
  sensitiveRateLimitInfo,
  uploadLimiter,
} from '../../middlewares/rateLimiter/index.js';
import {
  getUserSessions,
  revokeUserSession,
  revokeAllUserSessions,
  getLoginHistory as getCompanyLoginHistory,
  getPasswordHistory,
  toggleForcePasswordChange,
} from './security/userSecurity.controller.js';
import {
  getSessionsQuerySchema,
  sessionIdParamSchema,
  getLoginHistoryQuerySchema,
  getPasswordHistoryQuerySchema,
  forcePasswordChangeSchema,
} from './security/userSecurity.validation.js';
import {
  createUserSchema,
  updateUserSchema,
  updateMyProfileSchema,
  changePasswordSchema,
  resetUserPasswordSchema,
  updateUserStatusSchema,
  userIdParamSchema,
  getUsersQuerySchema,
} from './user.validation.js';

const router = Router();

// =========================================================================
// CURRENT AUTHENTICATED USER ROUTES (/me) - MUST BE DEFINED BEFORE /:id
// =========================================================================

// GET /api/users/me - Get current user's profile
router.get('/me', verifyToken, getMyProfile);

// PATCH /api/users/me - Update current user's safe profile info (supports JSON & photo upload)
router.patch(
  '/me',
  verifyToken,
  uploadLimiter,
  handleUserPhotoUpload,
  validate(updateMyProfileSchema, 'body'),
  updateMyProfile
);

// PATCH /api/users/me/password - Change current user's password
router.patch(
  '/me/password',
  verifyToken,
  sensitiveRateLimiter,
  sensitiveRateLimitInfo,
  validate(changePasswordSchema, 'body'),
  changeMyPassword
);

// =========================================================================
// USER COLLECTION & ADMIN ROUTES
// =========================================================================

// GET /api/users - List users with pagination, multi-tenant isolation, & search (Admin only)
router.get('/', verifyToken, adminOnly, validate(getUsersQuerySchema, 'query'), getAll);

// POST /api/users - Create new user account (Admin only)
router.post('/', verifyToken, adminOnly, validate(createUserSchema, 'body'), create);

// =========================================================================
// =========================================================================
// AVAILABILITY & VALIDATION ENDPOINTS (Must precede /:id)
// =========================================================================

// GET /api/users/check-username - Check if username is available
router.get('/check-username', verifyToken, adminOnly, checkUsername);

// GET /api/users/check-email - Check if email is available
router.get('/check-email', verifyToken, adminOnly, checkEmail);

// GET /api/users/check-availability - Check both username and email availability
router.get('/check-availability', verifyToken, adminOnly, checkAvailability);

// =========================================================================
// SECURITY AUDIT & SESSION MANAGEMENT ROUTES (Must precede /:id)
// =========================================================================
const securityAdminGuard = requireRoles('admin', 'superadmin', 'company_admin');

router.get(
  '/sessions',
  verifyToken,
  securityAdminGuard,
  validate(getSessionsQuerySchema, 'query'),
  getUserSessions
);

router.delete(
  '/sessions/:sessionId',
  verifyToken,
  securityAdminGuard,
  validate(sessionIdParamSchema, 'params'),
  revokeUserSession
);

router.post(
  '/sessions/:sessionId/revoke',
  verifyToken,
  securityAdminGuard,
  validate(sessionIdParamSchema, 'params'),
  revokeUserSession
);

router.get(
  '/login-history',
  verifyToken,
  securityAdminGuard,
  validate(getLoginHistoryQuerySchema, 'query'),
  getCompanyLoginHistory
);

router.get(
  '/password-history',
  verifyToken,
  securityAdminGuard,
  validate(getPasswordHistoryQuerySchema, 'query'),
  getPasswordHistory
);

// =========================================================================
// SPECIFIC USER BY ID ROUTES (/:id)
// =========================================================================

// GET /api/users/:id - Get user profile by ID
router.get('/:id', verifyToken, validate(userIdParamSchema, 'params'), getById);

// PATCH /api/users/:id - Update user account details (Admin only, immutable fields rejected)
router.patch(
  '/:id',
  verifyToken,
  adminOnly,
  validate(userIdParamSchema, 'params'),
  validate(updateUserSchema, 'body'),
  update
);

// PUT /api/users/:id - Update user account details (Admin only, alias for PATCH)
router.put(
  '/:id',
  verifyToken,
  adminOnly,
  validate(userIdParamSchema, 'params'),
  validate(updateUserSchema, 'body'),
  update
);

// PATCH /api/users/:id/password - Change / reset user password
router.patch(
  '/:id/password',
  verifyToken,
  sensitiveRateLimiter,
  sensitiveRateLimitInfo,
  validate(userIdParamSchema, 'params'),
  validate(resetUserPasswordSchema, 'body'),
  changePassword
);

// POST /api/users/:id/sessions/revoke-all - Terminate all sessions for a user
router.post(
  '/:id/sessions/revoke-all',
  verifyToken,
  securityAdminGuard,
  sensitiveRateLimiter,
  validate(userIdParamSchema, 'params'),
  revokeAllUserSessions
);

// PATCH /api/users/:id/force-password-change - Require or clear password change flag
router.patch(
  '/:id/force-password-change',
  verifyToken,
  securityAdminGuard,
  sensitiveRateLimiter,
  validate(userIdParamSchema, 'params'),
  validate(forcePasswordChangeSchema, 'body'),
  toggleForcePasswordChange
);

// =========================================================================
// DEDICATED ACCOUNT STATUS ENDPOINTS (Admin only)
// =========================================================================

// PATCH /api/users/:id/activate - Activate account
router.patch(
  '/:id/activate',
  verifyToken,
  adminOnly,
  validate(userIdParamSchema, 'params'),
  activateUser
);

// PATCH /api/users/:id/deactivate - Deactivate account (Preferred over delete)
router.patch(
  '/:id/deactivate',
  verifyToken,
  adminOnly,
  validate(userIdParamSchema, 'params'),
  deactivateUser
);

// PATCH /api/users/:id/block - Block account
router.patch(
  '/:id/block',
  verifyToken,
  adminOnly,
  validate(userIdParamSchema, 'params'),
  blockUser
);

// PATCH /api/users/:id/unblock - Unblock account
router.patch(
  '/:id/unblock',
  verifyToken,
  adminOnly,
  validate(userIdParamSchema, 'params'),
  unblockUser
);

// PATCH /api/users/:id/status - Dedicated status change endpoint with lock minutes support
router.patch(
  '/:id/status',
  verifyToken,
  adminOnly,
  validate(userIdParamSchema, 'params'),
  validate(updateUserStatusSchema, 'body'),
  updateStatus
);

// =========================================================================
// DELETE GUARD (Hard deletion prohibited)
// =========================================================================

// DELETE /api/users/:id - Prohibited guard (Informs client to deactivate instead)
router.delete('/:id', verifyToken, adminOnly, validate(userIdParamSchema, 'params'), deleteUser);

export default router;
