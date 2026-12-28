import { getDatabasePool } from '../../../database/connection.js';
import * as repo from './rolePermission.repository.js';
import { toRolePermissionsFlatDTO } from './rolePermission.mapper.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ForbiddenError from '../../../shared/errors/ForbiddenError.js';
import { ROLE_PERMISSION_PRESETS } from '../shared/permission.catalog.js';
import {
  resolveActorContext,
  resolveEffectiveCompanyId,
  verifyRoleInScope,
  verifyActionIdsExist,
  verifyModuleActionExists,
  isProtectedSystemRole,
  buildModuleTreeWithActions,
} from '../shared/permission.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const assertWritableRole = async (client, roleId, actorUser) => {
  const role = await verifyRoleInScope(client, roleId, actorUser, { forWrite: true });
  if (isProtectedSystemRole(role)) {
    throw new ForbiddenError('System role permissions (SUPERADMIN / ADMIN) cannot be modified');
  }
  return role;
};

export const getRolePermissions = async (roleId, query = {}, actorUser = null) => {
  const pool = getPool();
  const role = await verifyRoleInScope(pool, roleId, actorUser);
  const includeInactive =
    query.include_inactive === 'true' || query.include_inactive === true;

  const rows = await repo.getRoleFlatPermissions(
    role.id,
    {
      isSystemAdminRole: isProtectedSystemRole(role),
      includeInactive,
    },
    pool
  );

  return {
    role: {
      id: Number(role.id),
      company_id: role.company_id ? Number(role.company_id) : null,
      role_code: role.role_code,
      role_name: role.role_name,
      is_system_role: Boolean(role.is_system_role),
    },
    permissions: toRolePermissionsFlatDTO(rows),
  };
};

export const getRolePermissionsTree = async (roleId, query = {}, actorUser = null) => {
  const pool = getPool();
  const role = await verifyRoleInScope(pool, roleId, actorUser);
  const includeInactive =
    query.include_inactive === 'true' || query.include_inactive === true;

  const rows = await repo.getRoleFlatPermissions(
    role.id,
    {
      isSystemAdminRole: isProtectedSystemRole(role),
      includeInactive,
    },
    pool
  );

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
      });
    }
  }

  const tree = buildModuleTreeWithActions(Array.from(modulesMap.values()), actionsByModuleId);

  return {
    role: {
      id: Number(role.id),
      company_id: role.company_id ? Number(role.company_id) : null,
      role_code: role.role_code,
      role_name: role.role_name,
      is_system_role: Boolean(role.is_system_role),
    },
    tree,
  };
};

export const bulkUpsertRolePermissions = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const role = await assertWritableRole(client, data.role_id, user);
    const actionIds = data.permissions.map((p) => Number(p.action_id));
    await verifyActionIdsExist(client, actionIds, { requireActive: true });

    await repo.bulkUpsertRolePermissions(role.id, data.permissions, userId, client);

    await recordAuditLog({
      client,
      companyId: role.company_id ? Number(role.company_id) : null,
      userId,
      module: 'ROLE_PERMISSIONS',
      action: 'BULK_UPSERT',
      entityName: 'role_permissions',
      entityId: role.id,
      newValues: {
        role_id: Number(role.id),
        updated_count: data.permissions.length,
      },
      requestContext,
    });

    await client.query('COMMIT');
    return {
      role_id: Number(role.id),
      updated_count: data.permissions.length,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const setSingleRolePermission = async (
  roleId,
  actionId,
  data,
  userOrId = null,
  requestContext = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const role = await assertWritableRole(client, roleId, user);
    const action = await verifyModuleActionExists(client, actionId, { requireActive: true });

    const saved = await repo.upsertSingleRolePermission(
      role.id,
      action.id,
      data.is_allowed,
      userId,
      client
    );

    await recordAuditLog({
      client,
      companyId: role.company_id ? Number(role.company_id) : null,
      userId,
      module: 'ROLE_PERMISSIONS',
      action: 'UPSERT',
      entityName: 'role_permissions',
      entityId: saved.id,
      newValues: saved,
      requestContext,
    });

    await client.query('COMMIT');
    return {
      id: Number(saved.id),
      role_id: Number(saved.role_id),
      action_id: Number(saved.action_id),
      is_allowed: Boolean(saved.is_allowed),
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const copyRolePermissions = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const sourceRole = await verifyRoleInScope(client, data.source_role_id, user);
    const targetRole = await assertWritableRole(client, data.target_role_id, user);

    let copiedCount = 0;
    if (isProtectedSystemRole(sourceRole)) {
      const grantAllRes = await client.query(
        `
          INSERT INTO role_permissions (role_id, action_id, is_allowed, created_by, updated_by)
          SELECT $1, ma.id, TRUE, $2, $2
          FROM module_actions ma
          JOIN modules m ON m.id = ma.module_id
          WHERE ma.is_active = TRUE AND m.is_active = TRUE
          ON CONFLICT (role_id, action_id)
          DO UPDATE SET
            is_allowed = TRUE,
            updated_by = EXCLUDED.updated_by,
            updated_at = NOW()
        `,
        [targetRole.id, userId]
      );
      copiedCount = grantAllRes.rowCount;
    } else {
      copiedCount = await repo.copyRolePermissionsFromSource(
        sourceRole.id,
        targetRole.id,
        data.overwrite ?? true,
        userId,
        client
      );
    }

    await recordAuditLog({
      client,
      companyId: targetRole.company_id ? Number(targetRole.company_id) : null,
      userId,
      module: 'ROLE_PERMISSIONS',
      action: 'COPY_PERMISSIONS',
      entityName: 'role_permissions',
      entityId: targetRole.id,
      newValues: {
        source_role_id: Number(sourceRole.id),
        target_role_id: Number(targetRole.id),
        copied_count: copiedCount,
      },
      requestContext,
    });

    await client.query('COMMIT');
    return {
      source_role_id: Number(sourceRole.id),
      target_role_id: Number(targetRole.id),
      copied_count: copiedCount,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const applyPresetToRole = async (
  roleId,
  data = {},
  userOrId = null,
  requestContext = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const role = await assertWritableRole(client, roleId, user);
    const presetKey = (data.preset_code || role.role_code || '').trim().toUpperCase();
    const preset = ROLE_PERMISSION_PRESETS[presetKey];
    if (!preset) {
      throw new BadRequestError(
        `No default permission preset found for "${presetKey}". Available presets: ${Object.keys(ROLE_PERMISSION_PRESETS).join(', ')}`
      );
    }

    const actionsRes = await client.query(
      `
        SELECT ma.id AS action_id, m.code AS module_code, ma.action_code
        FROM module_actions ma
        JOIN modules m ON m.id = ma.module_id
        WHERE ma.is_active = TRUE AND m.is_active = TRUE
      `
    );

    const payload = [];
    for (const row of actionsRes.rows) {
      const allowedList = preset[row.module_code] || [];
      const isAllowed = allowedList.includes(row.action_code);
      if (isAllowed) {
        payload.push({ action_id: Number(row.action_id), is_allowed: true });
      }
    }

    await client.query(`DELETE FROM role_permissions WHERE role_id = $1`, [role.id]);
    if (payload.length > 0) {
      await repo.bulkUpsertRolePermissions(role.id, payload, userId, client);
    }

    await recordAuditLog({
      client,
      companyId: role.company_id ? Number(role.company_id) : null,
      userId,
      module: 'ROLE_PERMISSIONS',
      action: 'APPLY_PRESET',
      entityName: 'role_permissions',
      entityId: role.id,
      newValues: { role_id: Number(role.id), preset_code: presetKey, granted_count: payload.length },
      requestContext,
    });

    await client.query('COMMIT');
    return {
      role_id: Number(role.id),
      preset_code: presetKey,
      granted_count: payload.length,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const deleteSingleRolePermission = async (
  roleId,
  actionId,
  userOrId = null,
  requestContext = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const role = await assertWritableRole(client, roleId, user);
    const deleted = await repo.deleteSingleRolePermission(role.id, actionId, client);

    await recordAuditLog({
      client,
      companyId: role.company_id ? Number(role.company_id) : null,
      userId,
      module: 'ROLE_PERMISSIONS',
      action: 'DELETE',
      entityName: 'role_permissions',
      entityId: Number(role.id),
      oldValues: { role_id: Number(role.id), action_id: Number(actionId) },
      requestContext,
    });

    await client.query('COMMIT');
    return { deleted, role_id: Number(role.id), action_id: Number(actionId) };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const getRolePermissionStats = async (query = {}, actorUser = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(
    actorUser,
    query.company_id || query.companyId
  );
  return repo.getRolePermissionStats(effectiveCompanyId);
};
