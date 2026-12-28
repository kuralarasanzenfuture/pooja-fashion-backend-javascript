import { getDatabasePool } from '../../../database/connection.js';
import * as repo from './module.repository.js';
import { toModuleDTO, toModulesDTO } from './module.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import { DEFAULT_MODULE_CATALOG } from '../shared/permission.catalog.js';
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

const assertNoCircularParent = async (client, moduleId, candidateParentId) => {
  if (candidateParentId === null || candidateParentId === undefined) return;
  if (Number(candidateParentId) === Number(moduleId)) {
    throw new BadRequestError('A module cannot be its own parent');
  }

  let current = await verifyModuleExists(client, candidateParentId);
  const visited = new Set([Number(moduleId)]);

  while (current) {
    if (visited.has(Number(current.id))) {
      throw new BadRequestError('Circular module hierarchy detected: cannot assign a descendant as parent');
    }
    visited.add(Number(current.id));
    if (!current.parent_id) break;
    current = await verifyModuleExists(client, current.parent_id);
  }
};

export const getModules = async (query = {}) => {
  const { rows, total, page, limit } = await repo.findModules(query);
  return {
    modules: toModulesDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllModules = async (query = {}) => {
  const rows = await repo.findAllModules(query);
  return toModulesDTO(rows);
};

export const getModuleTree = async (query = {}) => {
  const pool = getPool();
  const includeActions = query.include_actions === 'true' || query.include_actions === true;
  const onlyActive = query.is_active === 'true' || query.is_active === true;

  const modules = await repo.findAllModules(
    query.is_active !== undefined ? { is_active: query.is_active } : {},
    pool
  );

  let actionsByModuleId = {};
  if (includeActions && modules.length > 0) {
    const actions = await repo.findActionsByModuleIds(
      modules.map((m) => Number(m.id)),
      { onlyActive },
      pool
    );
    actionsByModuleId = actions.reduce((acc, a) => {
      const mId = Number(a.module_id);
      if (!acc[mId]) acc[mId] = [];
      acc[mId].push({
        id: Number(a.id),
        module_id: mId,
        code: a.action_code,
        action_code: a.action_code,
        name: a.action_name,
        action_name: a.action_name,
        description: a.description ?? null,
        is_active: Boolean(a.is_active),
      });
      return acc;
    }, {});
  }

  return buildModuleTreeWithActions(modules, actionsByModuleId);
};

export const getModuleStats = async () => {
  return repo.getModuleStats();
};

export const checkModuleCode = async (code, excludeId = null) => {
  const existing = await repo.findModuleByCode(code, excludeId);
  return {
    code,
    available: !existing,
    exists: Boolean(existing),
  };
};

export const getModuleById = async (id) => {
  const pool = getPool();
  const mod = await repo.findModuleById(id, pool);
  if (!mod) throw new NotFoundError(`Module with ID ${id} not found`);

  const [actions, children] = await Promise.all([
    repo.findActionsByModuleIds([Number(id)], {}, pool),
    repo.findChildModules(id, pool),
  ]);

  return toModuleDTO({
    ...mod,
    actions,
    children,
  });
};

export const createModule = async (data, userOrId = null, requestContext = null) => {
  const { userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const dup = await repo.findModuleByCode(data.code, null, client);
    if (dup) {
      throw new ConflictError(`Module code "${data.code}" already exists`);
    }

    if (data.parent_id !== null && data.parent_id !== undefined) {
      await verifyModuleExists(client, data.parent_id);
      const existingParentActions = await repo.findActionsByModuleIds([data.parent_id], {}, client);
      if (existingParentActions.length > 0) {
        throw new BadRequestError(
          `Cannot add sub-modules under "${data.parent_id}" because it already has direct actions attached`
        );
      }
    }

    const created = await repo.createModule(data, client);
    const fullRow = await repo.findModuleById(created.id, client);

    await recordAuditLog({
      client,
      companyId: null,
      userId,
      module: 'MODULES_MASTER',
      action: 'CREATE',
      entityName: 'modules',
      entityId: fullRow.id,
      newValues: fullRow,
      requestContext,
    });

    await client.query('COMMIT');
    return toModuleDTO(fullRow);
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') {
      throw new ConflictError(`Module code "${data.code}" already exists`);
    }
    throw error;
  } finally {
    client.release();
  }
};

export const updateModule = async (id, data, userOrId = null, requestContext = null) => {
  const { userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await repo.findModuleById(id, client);
    if (!existing) throw new NotFoundError(`Module with ID ${id} not found`);

    if (data.code !== undefined && data.code.toUpperCase() !== existing.code.toUpperCase()) {
      const dup = await repo.findModuleByCode(data.code, id, client);
      if (dup) {
        throw new ConflictError(`Module code "${data.code}" already exists`);
      }
    }

    if (data.parent_id !== undefined) {
      await assertNoCircularParent(client, id, data.parent_id);
      if (data.parent_id !== null) {
        const existingParentActions = await repo.findActionsByModuleIds([data.parent_id], {}, client);
        if (existingParentActions.length > 0) {
          throw new BadRequestError(
            `Parent module #${data.parent_id} already has direct actions attached and cannot act as a container`
          );
        }
      }
    }

    await repo.updateModule(id, data, client);
    const updatedRow = await repo.findModuleById(id, client);

    await recordAuditLog({
      client,
      companyId: null,
      userId,
      module: 'MODULES_MASTER',
      action: 'UPDATE',
      entityName: 'modules',
      entityId: updatedRow.id,
      oldValues: existing,
      newValues: updatedRow,
      requestContext,
    });

    await client.query('COMMIT');
    return toModuleDTO(updatedRow);
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') {
      throw new ConflictError(`Module code "${data.code}" already exists`);
    }
    throw error;
  } finally {
    client.release();
  }
};

export const updateModuleStatus = async (id, data = {}, userOrId = null, requestContext = null) => {
  const { userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await repo.findModuleById(id, client);
    if (!existing) throw new NotFoundError(`Module with ID ${id} not found`);

    const nextActive =
      data.is_active !== undefined ? Boolean(data.is_active) : !Boolean(existing.is_active);

    await repo.updateModule(id, { is_active: nextActive }, client);
    const updatedRow = await repo.findModuleById(id, client);

    await recordAuditLog({
      client,
      companyId: null,
      userId,
      module: 'MODULES_MASTER',
      action: 'UPDATE_STATUS',
      entityName: 'modules',
      entityId: updatedRow.id,
      oldValues: { is_active: existing.is_active },
      newValues: { is_active: updatedRow.is_active },
      requestContext,
    });

    await client.query('COMMIT');
    return toModuleDTO(updatedRow);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const deleteModule = async (id, userOrId = null, requestContext = null) => {
  const { userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await repo.findModuleById(id, client);
    if (!existing) throw new NotFoundError(`Module with ID ${id} not found`);

    const referenced = await repo.hasModuleReferences(id, client);
    if (referenced) {
      throw new ConflictError(
        `Cannot delete module "${existing.name}" while child modules or module actions exist`
      );
    }

    await repo.deleteModule(id, client);

    await recordAuditLog({
      client,
      companyId: null,
      userId,
      module: 'MODULES_MASTER',
      action: 'DELETE',
      entityName: 'modules',
      entityId: Number(id),
      oldValues: existing,
      requestContext,
    });

    await client.query('COMMIT');
    return { deleted: true, id: Number(id) };
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23503') {
      throw new ConflictError('Cannot delete module because it is still referenced');
    }
    throw error;
  } finally {
    client.release();
  }
};

export const upsertCatalogModuleAndActions = async (client) => {
  let modulesSynced = 0;
  let actionsSynced = 0;

  const upsertSingleModule = async (modDef, parentId = null) => {
    const res = await client.query(
      `
        INSERT INTO modules (name, code, description, parent_id, sort_order, is_active)
        VALUES ($1, $2, $3, $4, $5, TRUE)
        ON CONFLICT (code)
        DO UPDATE SET
          name = EXCLUDED.name,
          description = EXCLUDED.description,
          parent_id = EXCLUDED.parent_id,
          sort_order = EXCLUDED.sort_order,
          is_active = TRUE,
          updated_at = NOW()
        RETURNING id
      `,
      [modDef.name, modDef.code, modDef.description ?? null, parentId, modDef.sort_order ?? 0]
    );
    const modId = Number(res.rows[0].id);
    modulesSynced++;

    if (Array.isArray(modDef.actions)) {
      for (const act of modDef.actions) {
        await client.query(
          `
            INSERT INTO module_actions (module_id, action_code, action_name, description, is_active)
            VALUES ($1, $2, $3, $4, TRUE)
            ON CONFLICT (module_id, action_code)
            DO UPDATE SET
              action_name = EXCLUDED.action_name,
              description = EXCLUDED.description,
              is_active = TRUE,
              updated_at = NOW()
          `,
          [modId, act.action_code, act.action_name, act.description ?? null]
        );
        actionsSynced++;
      }
    }

    if (Array.isArray(modDef.children)) {
      for (const childDef of modDef.children) {
        await upsertSingleModule(childDef, modId);
      }
    }
  };

  for (const modDef of DEFAULT_MODULE_CATALOG) {
    await upsertSingleModule(modDef, null);
  }

  return { modules_synced: modulesSynced, actions_synced: actionsSynced };
};

export const seedDefaultModules = async (userOrId = null, requestContext = null) => {
  const { userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const summary = await upsertCatalogModuleAndActions(client);

    await recordAuditLog({
      client,
      companyId: null,
      userId,
      module: 'MODULES_MASTER',
      action: 'SEED_DEFAULTS',
      entityName: 'modules',
      entityId: 0,
      newValues: summary,
      requestContext,
    });

    await client.query('COMMIT');
    return summary;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
