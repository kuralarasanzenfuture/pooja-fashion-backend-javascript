import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ForbiddenError from '../../../shared/errors/ForbiddenError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveActorContext,
  resolveEffectiveCompanyId,
  assertTenantAccess,
  verifyCompanyExists,
  toNumber,
  toIsoString,
} from '../../employeeManagement/shared/employeeManagement.utils.js';

export {
  resolveActorContext,
  resolveEffectiveCompanyId,
  assertTenantAccess,
  verifyCompanyExists,
  toNumber,
  toIsoString,
};

const ADMIN_ROLE_CODES = new Set(['SUPERADMIN', 'ADMIN', 'SUPER_ADMIN']);

export const isSuperAdminUser = (user) => {
  if (!user) return false;
  const code = String(user.roleCode || user.role_code || user.role || '')
    .trim()
    .toUpperCase();
  return code === 'SUPERADMIN' || code === 'SUPER_ADMIN';
};

export const isAdminUser = (user) => {
  if (!user) return false;
  const code = String(user.roleCode || user.role_code || user.role || '')
    .trim()
    .toUpperCase();
  return ADMIN_ROLE_CODES.has(code);
};

export const isProtectedSystemRole = (roleRow) => {
  if (!roleRow) return false;
  const code = String(roleRow.role_code || '').trim().toUpperCase();
  return Boolean(roleRow.is_system_role) || ADMIN_ROLE_CODES.has(code);
};

export const normalizePermissionCode = (val) => {
  if (!val || typeof val !== 'string') return '';
  return val
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
};

export const verifyModuleExists = async (db, moduleId, { requireActive = false } = {}) => {
  const res = await db.query(`SELECT * FROM modules WHERE id = $1 LIMIT 1`, [moduleId]);
  if (res.rowCount === 0) {
    throw new NotFoundError(`Module with ID ${moduleId} not found`);
  }
  const mod = res.rows[0];
  if (requireActive && !mod.is_active) {
    throw new BadRequestError(`Module "${mod.name}" is inactive`);
  }
  return mod;
};

export const verifyModuleActionExists = async (db, actionId, { requireActive = false } = {}) => {
  const res = await db.query(
    `
      SELECT ma.*, m.code AS module_code, m.name AS module_name, m.is_active AS module_is_active
      FROM module_actions ma
      JOIN modules m ON m.id = ma.module_id
      WHERE ma.id = $1
      LIMIT 1
    `,
    [actionId]
  );
  if (res.rowCount === 0) {
    throw new NotFoundError(`Module action with ID ${actionId} not found`);
  }
  const action = res.rows[0];
  if (requireActive && (!action.is_active || !action.module_is_active)) {
    throw new BadRequestError(`Action "${action.action_name}" or its module is inactive`);
  }
  return action;
};

export const verifyActionIdsExist = async (db, actionIds = [], { requireActive = true } = {}) => {
  if (!Array.isArray(actionIds) || actionIds.length === 0) {
    throw new BadRequestError('At least one action_id is required');
  }
  const uniqueIds = [...new Set(actionIds.map((id) => Number(id)))];
  const res = await db.query(
    `
      SELECT ma.id, ma.is_active, m.is_active AS module_is_active
      FROM module_actions ma
      JOIN modules m ON m.id = ma.module_id
      WHERE ma.id = ANY($1::bigint[])
    `,
    [uniqueIds]
  );
  const foundMap = new Map(res.rows.map((r) => [Number(r.id), r]));
  const missing = uniqueIds.filter((id) => !foundMap.has(id));
  if (missing.length > 0) {
    throw new BadRequestError(`Invalid action_id(s): ${missing.join(', ')}`);
  }
  if (requireActive) {
    const inactive = uniqueIds.filter((id) => {
      const row = foundMap.get(id);
      return !row.is_active || !row.module_is_active;
    });
    if (inactive.length > 0) {
      throw new BadRequestError(`Inactive action_id(s) cannot be assigned: ${inactive.join(', ')}`);
    }
  }
  return uniqueIds;
};

export const verifyRoleInScope = async (db, roleId, actorUser = null, { forWrite = false } = {}) => {
  const res = await db.query(`SELECT * FROM roles WHERE id = $1 LIMIT 1`, [roleId]);
  if (res.rowCount === 0) {
    throw new NotFoundError(`Role with ID ${roleId} not found`);
  }
  const role = res.rows[0];

  if (actorUser && !isSuperAdminUser(actorUser)) {
    const actorCompanyId =
      actorUser.companyId !== undefined && actorUser.companyId !== null
        ? Number(actorUser.companyId)
        : actorUser.company_id !== undefined && actorUser.company_id !== null
          ? Number(actorUser.company_id)
          : null;

    if (role.company_id !== null && role.company_id !== undefined) {
      if (actorCompanyId !== null && Number(role.company_id) !== actorCompanyId) {
        throw new ForbiddenError('Access denied: role belongs to another company');
      }
    } else if (forWrite && !isProtectedSystemRole(role)) {
      throw new ForbiddenError('Only SuperAdmin can modify global roles');
    }
  }

  return role;
};

export const resolveTargetUserCompany = async (
  db,
  targetUserId,
  actorUser = null,
  requestedCompanyId = null
) => {
  const res = await db.query(
    `
      SELECT u.id, u.company_id, u.branch_id, u.role_id, u.username, u.email, u.status,
             r.role_code, r.role_name, r.is_system_role
      FROM users u
      LEFT JOIN roles r ON r.id = u.role_id
      WHERE u.id = $1
      LIMIT 1
    `,
    [targetUserId]
  );
  if (res.rowCount === 0) {
    throw new NotFoundError(`User with ID ${targetUserId} not found`);
  }
  const targetUser = res.rows[0];

  const actorCompanyId =
    actorUser && !isSuperAdminUser(actorUser)
      ? resolveEffectiveCompanyId(actorUser, requestedCompanyId)
      : requestedCompanyId !== null && requestedCompanyId !== undefined
        ? Number(requestedCompanyId)
        : null;

  if (
    targetUser.company_id !== null &&
    targetUser.company_id !== undefined &&
    actorCompanyId !== null &&
    Number(targetUser.company_id) !== Number(actorCompanyId)
  ) {
    throw new ForbiddenError('Access denied: target user belongs to another company');
  }

  const resolvedCompanyId =
    targetUser.company_id !== null && targetUser.company_id !== undefined
      ? Number(targetUser.company_id)
      : actorCompanyId;

  if (resolvedCompanyId !== null && resolvedCompanyId !== undefined) {
    await verifyCompanyExists(db, resolvedCompanyId);
  }

  return { targetUser, companyId: resolvedCompanyId };
};

/**
 * Assemble hierarchical module tree with nested actions and recursive `has_any_allowed` flags.
 */
export const buildModuleTreeWithActions = (modules = [], actionsByModuleId = {}) => {
  const nodeMap = new Map();

  for (const mod of modules) {
    const modId = Number(mod.id);
    const modActions = actionsByModuleId[modId] || [];
    nodeMap.set(modId, {
      id: modId,
      name: mod.name,
      code: mod.code,
      description: mod.description ?? null,
      parent_id:
        mod.parent_id !== null && mod.parent_id !== undefined ? Number(mod.parent_id) : null,
      sort_order: Number(mod.sort_order ?? 0),
      is_active: mod.is_active !== undefined ? Boolean(mod.is_active) : true,
      has_any_allowed: modActions.some((a) => Boolean(a.is_allowed)),
      actions: modActions,
      children: [],
    });
  }

  const roots = [];
  for (const mod of modules) {
    const modId = Number(mod.id);
    const node = nodeMap.get(modId);
    if (node.parent_id && nodeMap.has(node.parent_id)) {
      nodeMap.get(node.parent_id).children.push(node);
    } else {
      roots.push(node);
    }
  }

  const rollupAllowed = (node) => {
    let anyAllowed = node.actions.some((a) => Boolean(a.is_allowed));
    for (const child of node.children) {
      if (rollupAllowed(child)) {
        anyAllowed = true;
      }
    }
    node.has_any_allowed = anyAllowed;
    return anyAllowed;
  };

  for (const root of roots) {
    rollupAllowed(root);
  }

  return roots;
};
