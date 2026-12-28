import { getDatabasePool } from '../../../database/connection.js';
import * as repo from './userPermission.repository.js';
import { toUserPermissionsFlatDTO } from './userPermission.mapper.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ForbiddenError from '../../../shared/errors/ForbiddenError.js';
import {
  resolveActorContext,
  resolveEffectiveCompanyId,
  resolveTargetUserCompany,
  verifyActionIdsExist,
  verifyModuleActionExists,
  isAdminUser,
  isProtectedSystemRole,
  buildModuleTreeWithActions,
} from '../shared/permission.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const buildPermissionLookupMaps = (flatRows = []) => {
  const allowedCodes = [];
  const permissionsMap = {};

  for (const row of flatRows) {
    if (!row.action_code) continue;
    const modCode = row.module_code;
    const actCode = row.action_code;
    const allowed = Boolean(row.is_allowed);

    if (!permissionsMap[modCode]) {
      permissionsMap[modCode] = {};
    }
    permissionsMap[modCode][actCode] = allowed;

    if (allowed) {
      allowedCodes.push(`${modCode}:${actCode}`);
    }
  }

  return { allowed_codes: allowedCodes, permissions_map: permissionsMap };
};

const buildTreeFromRows = (rows = []) => {
  const modulesMap = new Map();
  const actionsByModuleId = {};

  for (const r of rows) {
    const modId = Number(r.module_id);
    if (!modulesMap.has(modId)) {
      modulesMap.set(modId, {
        id: modId,
        name: r.module_name,
        code: r.module_code,
        description: r.module_description,
        parent_id: r.parent_id !== null && r.parent_id !== undefined ? Number(r.parent_id) : null,
        sort_order: Number(r.sort_order ?? 0),
        is_active: Boolean(r.module_is_active),
      });
    }
    if (r.action_id) {
      if (!actionsByModuleId[modId]) actionsByModuleId[modId] = [];
      actionsByModuleId[modId].push({
        id: Number(r.action_id),
        action_id: Number(r.action_id),
        code: r.action_code,
        action_code: r.action_code,
        name: r.action_name,
        action_name: r.action_name,
        description: r.action_description ?? null,
        is_allowed: Boolean(r.is_allowed),
        role_allowed:
          r.role_allowed_raw !== null && r.role_allowed_raw !== undefined
            ? Boolean(r.role_allowed_raw)
            : r.source === 'admin_bypass'
              ? true
              : null,
        user_override:
          r.user_override_raw !== null && r.user_override_raw !== undefined
            ? Boolean(r.user_override_raw)
            : null,
        source: r.source ?? 'default',
      });
    }
  }

  return buildModuleTreeWithActions(Array.from(modulesMap.values()), actionsByModuleId);
};

const assertCanReadTargetUser = (actorUser, targetUserId) => {
  if (!actorUser) return;
  if (isAdminUser(actorUser)) return;
  const actorId = Number(actorUser.id || actorUser.userId);
  if (actorId !== Number(targetUserId)) {
    throw new ForbiddenError('You can only view your own permissions');
  }
};

export const getUserPermissions = async (targetUserId, query = {}, actorUser = null) => {
  assertCanReadTargetUser(actorUser, targetUserId);
  const pool = getPool();

  const requestedCompanyId = query.company_id || query.companyId || null;
  const { targetUser, companyId } = await resolveTargetUserCompany(
    pool,
    targetUserId,
    actorUser,
    requestedCompanyId
  );

  const isAdminBypass = isProtectedSystemRole({
    role_code: targetUser.role_code,
    is_system_role: targetUser.is_system_role,
  });

  const rows = await repo.getEffectiveUserPermissions(
    {
      roleId: targetUser.role_id ? Number(targetUser.role_id) : null,
      userId: Number(targetUser.id),
      companyId,
      isAdminBypass,
      includeInactive: query.include_inactive === 'true' || query.include_inactive === true,
    },
    pool
  );

  const mapped = toUserPermissionsFlatDTO(rows);

  return {
    user: {
      id: Number(targetUser.id),
      username: targetUser.username,
      company_id: companyId,
      role_id: targetUser.role_id ? Number(targetUser.role_id) : null,
      role_code: targetUser.role_code || null,
      role_name: targetUser.role_name || null,
      is_admin_bypass: isAdminBypass,
    },
    permissions: mapped,
    ...buildPermissionLookupMaps(mapped),
  };
};

export const getUserPermissionsTree = async (targetUserId, query = {}, actorUser = null) => {
  assertCanReadTargetUser(actorUser, targetUserId);
  const pool = getPool();

  const requestedCompanyId = query.company_id || query.companyId || null;
  const { targetUser, companyId } = await resolveTargetUserCompany(
    pool,
    targetUserId,
    actorUser,
    requestedCompanyId
  );

  const isAdminBypass = isProtectedSystemRole({
    role_code: targetUser.role_code,
    is_system_role: targetUser.is_system_role,
  });

  const rows = await repo.getEffectiveUserPermissions(
    {
      roleId: targetUser.role_id ? Number(targetUser.role_id) : null,
      userId: Number(targetUser.id),
      companyId,
      isAdminBypass,
      includeInactive: query.include_inactive === 'true' || query.include_inactive === true,
    },
    pool
  );

  const overrideCount = rows.filter(
    (r) => r.user_override_raw !== null && r.user_override_raw !== undefined
  ).length;

  return {
    user: {
      id: Number(targetUser.id),
      username: targetUser.username,
      company_id: companyId,
      role_id: targetUser.role_id ? Number(targetUser.role_id) : null,
      role_code: targetUser.role_code || null,
      role_name: targetUser.role_name || null,
      is_admin_bypass: isAdminBypass,
      override_count: overrideCount,
    },
    tree: buildTreeFromRows(rows),
  };
};

export const getMyPermissions = async (actorUser, query = {}) => {
  const userId = Number(actorUser?.id || actorUser?.userId);
  if (!userId) throw new BadRequestError('Authenticated user ID not found');
  return getUserPermissions(userId, query, actorUser);
};

export const getMyPermissionsTree = async (actorUser, query = {}) => {
  const userId = Number(actorUser?.id || actorUser?.userId);
  if (!userId) throw new BadRequestError('Authenticated user ID not found');
  return getUserPermissionsTree(userId, query, actorUser);
};

export const bulkUpsertUserPermissions = async (data, userOrId = null, requestContext = null) => {
  const { user, userId: actorUserId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const requestedCompanyId = data.company_id || data.companyId || null;
    const { targetUser, companyId } = await resolveTargetUserCompany(
      client,
      data.user_id,
      user,
      requestedCompanyId
    );

    if (!companyId) {
      throw new BadRequestError(
        'company_id is required when assigning user permissions for a global account'
      );
    }

    const actionIds = data.permissions.map((p) => Number(p.action_id));
    await verifyActionIdsExist(client, actionIds, { requireActive: true });

    const { upsertedCount, deletedCount } = await repo.bulkUpsertUserPermissions(
      companyId,
      targetUser.id,
      data.permissions,
      actorUserId,
      client
    );

    await recordAuditLog({
      client,
      companyId,
      userId: actorUserId,
      module: 'USER_PERMISSIONS',
      action: 'BULK_UPSERT',
      entityName: 'user_permissions',
      entityId: targetUser.id,
      newValues: {
        user_id: Number(targetUser.id),
        company_id: companyId,
        upserted_count: upsertedCount,
        cleared_overrides_count: deletedCount,
      },
      requestContext,
    });

    await client.query('COMMIT');
    return {
      user_id: Number(targetUser.id),
      company_id: companyId,
      upserted_count: upsertedCount,
      cleared_overrides_count: deletedCount,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const setSingleUserPermission = async (
  targetUserId,
  actionId,
  data,
  userOrId = null,
  requestContext = null
) => {
  const { user, userId: actorUserId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const requestedCompanyId = data.company_id || data.companyId || null;
    const { targetUser, companyId } = await resolveTargetUserCompany(
      client,
      targetUserId,
      user,
      requestedCompanyId
    );

    if (!companyId) {
      throw new BadRequestError(
        'company_id is required when assigning user permissions for a global account'
      );
    }

    const action = await verifyModuleActionExists(client, actionId, { requireActive: true });
    const res = await repo.upsertSingleUserPermission(
      companyId,
      targetUser.id,
      action.id,
      data.is_allowed,
      actorUserId,
      client
    );

    await recordAuditLog({
      client,
      companyId,
      userId: actorUserId,
      module: 'USER_PERMISSIONS',
      action: res.cleared ? 'DELETE' : 'UPSERT',
      entityName: 'user_permissions',
      entityId: res.row?.id || targetUser.id,
      newValues: {
        user_id: Number(targetUser.id),
        action_id: Number(action.id),
        is_allowed: data.is_allowed,
      },
      requestContext,
    });

    await client.query('COMMIT');
    return {
      user_id: Number(targetUser.id),
      company_id: companyId,
      action_id: Number(action.id),
      user_override: res.row ? Boolean(res.row.is_allowed) : null,
      cleared: res.cleared,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const resetUserPermissionOverrides = async (
  targetUserId,
  query = {},
  userOrId = null,
  requestContext = null
) => {
  const { user, userId: actorUserId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const requestedCompanyId = query.company_id || query.companyId || null;
    const { targetUser, companyId } = await resolveTargetUserCompany(
      client,
      targetUserId,
      user,
      requestedCompanyId
    );

    if (!companyId) {
      throw new BadRequestError('company_id is required to clear overrides');
    }

    const clearedCount = await repo.deleteAllUserOverrides(companyId, targetUser.id, client);

    await recordAuditLog({
      client,
      companyId,
      userId: actorUserId,
      module: 'USER_PERMISSIONS',
      action: 'RESET_OVERRIDES',
      entityName: 'user_permissions',
      entityId: targetUser.id,
      newValues: { user_id: Number(targetUser.id), company_id: companyId, cleared_count: clearedCount },
      requestContext,
    });

    await client.query('COMMIT');
    return {
      user_id: Number(targetUser.id),
      company_id: companyId,
      cleared_count: clearedCount,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const getUserPermissionStats = async (query = {}, actorUser = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(
    actorUser,
    query.company_id || query.companyId
  );
  return repo.getUserPermissionStats(effectiveCompanyId);
};
