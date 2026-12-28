import * as userSecurityRepository from './userSecurity.repository.js';
import * as userRepository from '../user.repository.js';
import ForbiddenError from '../../../shared/errors/ForbiddenError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import { getPaginationParams, formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';

const resolveCompanyScope = (requestedCompanyId, currentUser) => {
  if (currentUser && String(currentUser.roleCode || '').toUpperCase() !== 'SUPERADMIN') {
    if (currentUser.companyId) {
      return Number(currentUser.companyId);
    }
  }
  return requestedCompanyId ? Number(requestedCompanyId) : null;
};

const assertTenantAccess = (targetCompanyId, currentUser, actionLabel = 'manage') => {
  if (
    currentUser &&
    String(currentUser.roleCode || '').toUpperCase() !== 'SUPERADMIN' &&
    currentUser.companyId
  ) {
    if (Number(targetCompanyId) !== Number(currentUser.companyId)) {
      throw new ForbiddenError(`You do not have permission to ${actionLabel} users in another company`);
    }
  }
};

export const listUserSessions = async (query = {}, currentUser = null) => {
  const { page, limit, offset } = getPaginationParams(query);
  const companyId = resolveCompanyScope(query.company_id, currentUser);

  const { rows, total, summary } = await userSecurityRepository.findSessions({
    limit,
    offset,
    companyId,
    userId: query.user_id ? Number(query.user_id) : null,
    status: query.status || 'all',
    deviceType: query.device_type || null,
    search: query.search ? String(query.search).trim() : null,
    sortBy: query.sortBy || 'last_activity_at',
    sortOrder: query.sortOrder || 'DESC',
  });

  const currentSessionId = currentUser?.sessionId || currentUser?.session_id || null;
  const sessions = rows.map((row) => ({
    ...row,
    id: row.id,
    user_id: Number(row.user_id),
    company_id: row.company_id ? Number(row.company_id) : null,
    is_active: Boolean(row.is_active),
    is_expired: Boolean(row.is_expired),
    is_current: Boolean(currentSessionId && String(row.id) === String(currentSessionId)),
  }));

  const meta = {
    ...formatPaginationMeta(total, page, limit),
    summary,
  };

  return { sessions, meta };
};

export const revokeSession = async (sessionId, currentUser = null, requestContext = null) => {
  const session = await userSecurityRepository.findSessionByIdWithUser(sessionId);
  if (!session) {
    throw new NotFoundError('User session not found');
  }

  assertTenantAccess(session.company_id, currentUser, 'revoke sessions for');

  const actorLabel = currentUser?.email || currentUser?.roleCode || 'Administrator';
  await userSecurityRepository.revokeSessionById(
    sessionId,
    `Terminated by ${actorLabel}`
  );

  await recordAuditLog({
    action: 'LOGOUT',
    module: 'users',
    entityType: 'UserSession',
    entityId: Number(session.user_id),
    entityName: session.username,
    companyId: session.company_id,
    userId: currentUser?.id,
    sessionId,
    description: `Terminated active session for "${session.username}"`,
    requestContext,
  });

  return {
    id: sessionId,
    user_id: Number(session.user_id),
    username: session.username,
    revoked: true,
  };
};

export const revokeAllSessionsForUser = async (userId, currentUser = null, requestContext = null) => {
  const target = await userRepository.findById(userId);
  if (!target) {
    throw new NotFoundError(`User with ID ${userId} not found`);
  }

  assertTenantAccess(target.company_id, currentUser, 'revoke sessions for');

  const actorLabel = currentUser?.email || currentUser?.roleCode || 'Administrator';
  const result = await userSecurityRepository.revokeAllSessionsByUser(
    userId,
    `All sessions terminated by ${actorLabel}`
  );

  await recordAuditLog({
    action: 'LOGOUT',
    module: 'users',
    entityType: 'User',
    entityId: Number(userId),
    entityName: target.username,
    companyId: target.company_id,
    userId: currentUser?.id,
    description: `Terminated ${result.revokedCount} active session(s) for "${target.username}"`,
    newData: { revoked_count: result.revokedCount },
    requestContext,
  });

  return {
    user_id: Number(userId),
    username: target.username,
    revoked_count: result.revokedCount,
  };
};

export const listLoginHistory = async (query = {}, currentUser = null) => {
  const { page, limit, offset } = getPaginationParams(query);
  const companyId = resolveCompanyScope(query.company_id, currentUser);

  const { rows, total, summary } = await userSecurityRepository.findLoginHistory({
    limit,
    offset,
    companyId,
    userId: query.user_id ? Number(query.user_id) : null,
    status: query.status || null,
    startDate: query.start_date || null,
    endDate: query.end_date || null,
    search: query.search ? String(query.search).trim() : null,
    sortOrder: query.sortOrder || 'DESC',
  });

  const history = rows.map((row) => ({
    ...row,
    id: Number(row.id),
    user_id: row.user_id ? Number(row.user_id) : null,
    company_id: row.company_id ? Number(row.company_id) : null,
  }));

  const meta = {
    ...formatPaginationMeta(total, page, limit),
    summary,
  };

  return { history, meta };
};

export const listPasswordHistory = async (query = {}, currentUser = null) => {
  const { page, limit, offset } = getPaginationParams(query);
  const companyId = resolveCompanyScope(query.company_id, currentUser);

  const { rows, total, summary } = await userSecurityRepository.findPasswordHistory({
    limit,
    offset,
    companyId,
    userId: query.user_id ? Number(query.user_id) : null,
    mustChangePassword: query.must_change_password,
    startDate: query.start_date || null,
    endDate: query.end_date || null,
    search: query.search ? String(query.search).trim() : null,
    sortOrder: query.sortOrder || 'DESC',
  });

  const history = rows.map((row) => ({
    ...row,
    id: Number(row.id),
    user_id: Number(row.user_id),
    company_id: row.company_id ? Number(row.company_id) : null,
    is_current_hash: Boolean(row.is_current_hash),
    is_within_reuse_window: Boolean(row.is_within_reuse_window),
    must_change_password: Boolean(row.must_change_password),
  }));

  const meta = {
    ...formatPaginationMeta(total, page, limit),
    summary,
  };

  return { history, meta };
};

export const setForcePasswordChange = async (userId, mustChangePassword, currentUser = null, requestContext = null) => {
  const target = await userRepository.findById(userId);
  if (!target) {
    throw new NotFoundError(`User with ID ${userId} not found`);
  }

  assertTenantAccess(target.company_id, currentUser, 'update password policy for');

  const updated = await userSecurityRepository.updateMustChangePasswordFlag(
    userId,
    mustChangePassword,
    currentUser?.id || null
  );

  await recordAuditLog({
    action: 'UPDATE',
    module: 'users',
    entityType: 'User',
    entityId: Number(userId),
    entityName: target.username,
    companyId: target.company_id,
    userId: currentUser?.id,
    description: updated?.must_change_password
      ? `Required "${target.username}" to change password on next login`
      : `Cleared forced password change flag for "${target.username}"`,
    oldData: { must_change_password: Boolean(target.must_change_password) },
    newData: { must_change_password: Boolean(updated?.must_change_password) },
    requestContext,
  });

  return updated;
};

export default {
  listUserSessions,
  revokeSession,
  revokeAllSessionsForUser,
  listLoginHistory,
  listPasswordHistory,
  setForcePasswordChange,
};
