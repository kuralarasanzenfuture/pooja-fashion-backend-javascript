import { getDatabasePool } from '../../../database/connection.js';
import * as repo from './moduleAction.repository.js';
import { toModuleActionDTO, toModuleActionsDTO } from './moduleAction.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import { ACTION_TEMPLATES } from '../shared/permission.catalog.js';
import {
  resolveActorContext,
  verifyModuleExists,
  buildModuleTreeWithActions,
} from '../shared/permission.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

const assertLeafModule = async (client, moduleId) => {
  await verifyModuleExists(client, moduleId);
  const hasChildren = await repo.hasChildModules(moduleId, client);
  if (hasChildren) {
    throw new BadRequestError('Cannot assign actions to a parent container module; use a leaf module');
  }
};

export const getModuleActions = async (query = {}) => {
  const { rows, total, page, limit } = await repo.findModuleActions(query);
  return {
    actions: toModuleActionsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllModuleActions = async (query = {}) => {
  const rows = await repo.findAllModuleActions(query);
  return toModuleActionsDTO(rows);
};

export const getModuleActionStats = async () => {
  return repo.getModuleActionStats();
};

export const getActionsByModule = async (moduleId) => {
  const pool = getPool();
  await verifyModuleExists(pool, moduleId);
  const rows = await repo.findModuleActionsByModuleId(moduleId, pool);
  return toModuleActionsDTO(rows);
};

export const getModuleActionById = async (id) => {
  const row = await repo.findModuleActionById(id);
  if (!row) throw new NotFoundError(`Module action with ID ${id} not found`);
  return toModuleActionDTO(row);
};

export const getModuleActionsTree = async (query = {}) => {
  const pool = getPool();
  const onlyActive = query.is_active === undefined ? true : query.is_active === 'true' || query.is_active === true;
  const { modules, actions } = await repo.getActiveModulesAndActions({ onlyActive }, pool);

  const actionsByModuleId = {};
  for (const a of actions) {
    const mId = Number(a.module_id);
    if (!actionsByModuleId[mId]) actionsByModuleId[mId] = [];
    actionsByModuleId[mId].push({
      id: Number(a.id),
      module_id: mId,
      code: a.action_code,
      action_code: a.action_code,
      name: a.action_name,
      action_name: a.action_name,
      description: a.description ?? null,
      is_active: Boolean(a.is_active),
    });
  }

  return buildModuleTreeWithActions(modules, actionsByModuleId);
};

export const getModuleActionsFlat = async (query = {}) => {
  const pool = getPool();
  const onlyActive = query.is_active === undefined ? true : query.is_active === 'true' || query.is_active === true;
  const { modules, actions } = await repo.getActiveModulesAndActions({ onlyActive }, pool);

  const actionsByModule = new Map();
  for (const a of actions) {
    const mId = Number(a.module_id);
    if (!actionsByModule.has(mId)) actionsByModule.set(mId, []);
    actionsByModule.get(mId).push(a);
  }

  const flat = [];
  for (const m of modules) {
    const mId = Number(m.id);
    const modActions = actionsByModule.get(mId) || [];
    if (modActions.length === 0) {
      flat.push({
        module_id: mId,
        module_name: m.name,
        module_code: m.code,
        parent_id: m.parent_id !== null && m.parent_id !== undefined ? Number(m.parent_id) : null,
        sort_order: Number(m.sort_order ?? 0),
        action_id: null,
        action_code: null,
        action_name: null,
        is_active: Boolean(m.is_active),
      });
    } else {
      for (const a of modActions) {
        flat.push({
          module_id: mId,
          module_name: m.name,
          module_code: m.code,
          parent_id: m.parent_id !== null && m.parent_id !== undefined ? Number(m.parent_id) : null,
          sort_order: Number(m.sort_order ?? 0),
          action_id: Number(a.id),
          action_code: a.action_code,
          action_name: a.action_name,
          is_active: Boolean(a.is_active),
        });
      }
    }
  }

  return flat;
};

export const createModuleAction = async (data, userOrId = null, requestContext = null) => {
  const { userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    await assertLeafModule(client, data.module_id);
    const dup = await repo.findActionByModuleAndCode(
      data.module_id,
      data.action_code,
      null,
      client
    );
    if (dup) {
      throw new ConflictError(
        `Action "${data.action_code}" already exists for module #${data.module_id}`
      );
    }

    const inserted = await repo.createModuleAction(data, client);
    const fullRow = await repo.findModuleActionById(inserted.id, client);

    await recordAuditLog({
      client,
      companyId: null,
      userId,
      module: 'MODULES_MASTER',
      action: 'CREATE',
      entityName: 'module_actions',
      entityId: fullRow.id,
      newValues: fullRow,
      requestContext,
    });

    await client.query('COMMIT');
    return toModuleActionDTO(fullRow);
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') {
      throw new ConflictError(
        `Action "${data.action_code}" already exists for module #${data.module_id}`
      );
    }
    throw error;
  } finally {
    client.release();
  }
};

export const bulkCreateModuleActions = async (data, userOrId = null, requestContext = null) => {
  const { userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    await assertLeafModule(client, data.module_id);

    const savedIds = [];
    for (const entry of data.actions) {
      const code = typeof entry === 'string' ? entry : entry.action_code;
      const tpl = ACTION_TEMPLATES[code] || {};
      const payload = {
        module_id: data.module_id,
        action_code: code,
        action_name:
          (typeof entry === 'object' && entry.action_name) || tpl.action_name || code,
        description:
          typeof entry === 'object' && entry.description !== undefined
            ? entry.description
            : tpl.description ?? null,
        is_active: typeof entry === 'object' && entry.is_active !== undefined ? entry.is_active : true,
      };
      const row = await repo.upsertModuleAction(payload, client);
      savedIds.push(Number(row.id));
    }

    const fullRows = await repo.findModuleActionsByModuleId(data.module_id, client);

    await recordAuditLog({
      client,
      companyId: null,
      userId,
      module: 'MODULES_MASTER',
      action: 'BULK_UPSERT',
      entityName: 'module_actions',
      entityId: data.module_id,
      newValues: { module_id: data.module_id, saved_ids: savedIds },
      requestContext,
    });

    await client.query('COMMIT');
    return toModuleActionsDTO(fullRows);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const updateModuleAction = async (id, data, userOrId = null, requestContext = null) => {
  const { userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await repo.findModuleActionById(id, client);
    if (!existing) throw new NotFoundError(`Module action with ID ${id} not found`);

    const targetModuleId = data.module_id ?? existing.module_id;
    const targetCode = data.action_code ?? existing.action_code;

    if (data.module_id !== undefined) {
      await assertLeafModule(client, targetModuleId);
    }

    const dup = await repo.findActionByModuleAndCode(targetModuleId, targetCode, id, client);
    if (dup) {
      throw new ConflictError(`Action "${targetCode}" already exists for module #${targetModuleId}`);
    }

    await repo.updateModuleAction(id, data, client);
    const updatedRow = await repo.findModuleActionById(id, client);

    await recordAuditLog({
      client,
      companyId: null,
      userId,
      module: 'MODULES_MASTER',
      action: 'UPDATE',
      entityName: 'module_actions',
      entityId: updatedRow.id,
      oldValues: existing,
      newValues: updatedRow,
      requestContext,
    });

    await client.query('COMMIT');
    return toModuleActionDTO(updatedRow);
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') {
      throw new ConflictError('Duplicate action_code for module');
    }
    throw error;
  } finally {
    client.release();
  }
};

export const updateModuleActionStatus = async (
  id,
  data = {},
  userOrId = null,
  requestContext = null
) => {
  const { userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await repo.findModuleActionById(id, client);
    if (!existing) throw new NotFoundError(`Module action with ID ${id} not found`);

    const nextActive =
      data.is_active !== undefined ? Boolean(data.is_active) : !Boolean(existing.is_active);

    await repo.updateModuleAction(id, { is_active: nextActive }, client);
    const updatedRow = await repo.findModuleActionById(id, client);

    await recordAuditLog({
      client,
      companyId: null,
      userId,
      module: 'MODULES_MASTER',
      action: 'UPDATE_STATUS',
      entityName: 'module_actions',
      entityId: updatedRow.id,
      oldValues: { is_active: existing.is_active },
      newValues: { is_active: updatedRow.is_active },
      requestContext,
    });

    await client.query('COMMIT');
    return toModuleActionDTO(updatedRow);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const deleteModuleAction = async (id, userOrId = null, requestContext = null) => {
  const { userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await repo.findModuleActionById(id, client);
    if (!existing) throw new NotFoundError(`Module action with ID ${id} not found`);

    const referenced = await repo.isActionReferenced(id, client);
    if (referenced) {
      throw new ConflictError(
        `Cannot delete action "${existing.action_code}" because role or user permissions reference it`
      );
    }

    await repo.deleteModuleAction(id, client);

    await recordAuditLog({
      client,
      companyId: null,
      userId,
      module: 'MODULES_MASTER',
      action: 'DELETE',
      entityName: 'module_actions',
      entityId: Number(id),
      oldValues: existing,
      requestContext,
    });

    await client.query('COMMIT');
    return { deleted: true, id: Number(id) };
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23503') {
      throw new ConflictError('Cannot delete action because it is still referenced by permissions');
    }
    throw error;
  } finally {
    client.release();
  }
};
