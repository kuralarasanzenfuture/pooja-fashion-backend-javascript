import { getDatabasePool } from '../../../database/connection.js';
import * as customerGroupRepo from './customerGroup.repository.js';
import { DEFAULT_CUSTOMER_GROUPS } from './customerGroup.types.js';
import { toCustomerGroupDTO, toCustomerGroupsDTO } from './customerGroup.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  normalizeUpperCode,
  verifyCompanyExists,
} from '../shared/customerManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getCustomerGroups = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await customerGroupRepo.findCustomerGroups({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });

  return {
    customer_groups: toCustomerGroupsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllCustomerGroups = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rows = await customerGroupRepo.findAllCustomerGroups({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toCustomerGroupsDTO(rows);
};

export const getCustomerGroupsByCompanyId = async (companyId, query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, companyId);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required');
  }

  const pool = getPool();
  await verifyCompanyExists(pool, effectiveCompanyId);

  const rows = await customerGroupRepo.findAllCustomerGroups({
    ...query,
    company_id: effectiveCompanyId,
  });
  return toCustomerGroupsDTO(rows);
};

export const getCustomerGroupStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const stats = await customerGroupRepo.getCustomerGroupStats(effectiveCompanyId);
  return {
    total: Number(stats?.total || 0),
    active: Number(stats?.active || 0),
    inactive: Number(stats?.inactive || 0),
    max_credit_limit: Number(stats?.max_credit_limit || 0),
  };
};

export const getCustomerGroupById = async (id, user = null) => {
  const row = await customerGroupRepo.findCustomerGroupById(id);
  if (!row) {
    throw new NotFoundError(`Customer group with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toCustomerGroupDTO(row);
};

export const checkCustomerGroupCode = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required to check customer group code');
  }
  const code = normalizeUpperCode(query.group_code);
  const excludeId = query.exclude_id || query.excludeId || null;
  const exists = await customerGroupRepo.existsByCode(effectiveCompanyId, code, excludeId);
  return {
    exists,
    group_code: code,
    company_id: String(effectiveCompanyId),
    message: exists
      ? `Customer group code '${code}' already exists`
      : `Customer group code '${code}' is available`,
  };
};

export const createCustomerGroup = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const effectiveCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required to create a customer group');
  }

  const pool = getPool();
  await verifyCompanyExists(pool, effectiveCompanyId);

  const groupCode = normalizeUpperCode(data.group_code || data.group_name);
  if (!groupCode) {
    throw new BadRequestError('Valid group_code or group_name is required');
  }

  const duplicate = await customerGroupRepo.existsByCode(effectiveCompanyId, groupCode);
  if (duplicate) {
    throw new ConflictError(`Customer group with code '${groupCode}' already exists in this company`);
  }

  const created = await customerGroupRepo.createCustomerGroup({
    ...data,
    company_id: effectiveCompanyId,
    group_code: groupCode,
    created_by: userId,
  });

  await recordAuditLog({
    action: 'CREATE',
    module: 'customer_groups',
    entityType: 'CustomerGroup',
    entityId: created.id,
    entityName: `${created.group_name} (${created.group_code})`,
    companyId: created.company_id,
    userId,
    description: `Created customer group "${created.group_name}" (${created.group_code})`,
    oldData: null,
    newData: created,
    requestContext,
  });

  return toCustomerGroupDTO(created);
};

export const seedDefaultCustomerGroups = async (companyIdInput, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const effectiveCompanyId = resolveEffectiveCompanyId(user, companyIdInput);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required to seed default customer groups');
  }

  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, effectiveCompanyId);

    const created = [];
    const skipped = [];

    for (const template of DEFAULT_CUSTOMER_GROUPS) {
      const exists = await customerGroupRepo.existsByCode(
        effectiveCompanyId,
        template.group_code,
        null,
        client
      );
      if (exists) {
        skipped.push(template.group_code);
        continue;
      }

      const row = await customerGroupRepo.createCustomerGroup(
        {
          ...template,
          company_id: effectiveCompanyId,
          created_by: userId,
        },
        client
      );
      created.push(toCustomerGroupDTO(row));
    }

    await client.query('COMMIT');

    if (created.length > 0) {
      await recordAuditLog({
        action: 'CREATE',
        module: 'customer_groups',
        entityType: 'CustomerGroup',
        entityId: Number(created[0].id),
        entityName: `Seeded ${created.length} default customer group(s)`,
        companyId: effectiveCompanyId,
        userId,
        description: `Seeded default customer groups (${created.map((g) => g.group_code).join(', ')})`,
        oldData: null,
        newData: { created: created.map((g) => g.group_code), skipped },
        requestContext,
      });
    }

    return {
      seeded_count: created.length,
      skipped_count: skipped.length,
      skipped,
      customer_groups: created,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateCustomerGroup = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await customerGroupRepo.findCustomerGroupById(id);
  if (!existing) {
    throw new NotFoundError(`Customer group with ID ${id} not found`);
  }

  assertTenantAccess(user, existing.company_id);

  let normalizedCode;
  if (data.group_code !== undefined) {
    normalizedCode = normalizeUpperCode(data.group_code);
    if (!normalizedCode) {
      throw new BadRequestError('Group code cannot be empty');
    }
    const duplicate = await customerGroupRepo.existsByCode(
      existing.company_id,
      normalizedCode,
      id
    );
    if (duplicate) {
      throw new ConflictError(`Customer group with code '${normalizedCode}' already exists in this company`);
    }
  }

  const updated = await customerGroupRepo.updateCustomerGroup(id, {
    ...data,
    ...(normalizedCode !== undefined ? { group_code: normalizedCode } : {}),
    updated_by: userId,
  });

  await recordAuditLog({
    action: 'UPDATE',
    module: 'customer_groups',
    entityType: 'CustomerGroup',
    entityId: updated.id,
    entityName: `${updated.group_name} (${updated.group_code})`,
    companyId: updated.company_id,
    userId,
    description: `Updated customer group "${updated.group_name}" (${updated.group_code})`,
    oldData: existing,
    newData: updated,
    requestContext,
  });

  return toCustomerGroupDTO(updated);
};

export const updateCustomerGroupStatus = async (id, isActive, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await customerGroupRepo.findCustomerGroupById(id);
  if (!existing) {
    throw new NotFoundError(`Customer group with ID ${id} not found`);
  }

  assertTenantAccess(user, existing.company_id);

  const updated = await customerGroupRepo.updateCustomerGroupStatus(id, isActive, userId);

  await recordAuditLog({
    action: isActive ? 'ACTIVATE' : 'DEACTIVATE',
    module: 'customer_groups',
    entityType: 'CustomerGroup',
    entityId: updated.id,
    entityName: `${updated.group_name} (${updated.group_code})`,
    companyId: updated.company_id,
    userId,
    description: `${isActive ? 'Activated' : 'Deactivated'} customer group "${updated.group_name}"`,
    oldData: existing,
    newData: updated,
    requestContext,
  });

  return toCustomerGroupDTO(updated);
};

export const deleteCustomerGroup = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await customerGroupRepo.findCustomerGroupById(id);
  if (!existing) {
    throw new NotFoundError(`Customer group with ID ${id} not found`);
  }

  assertTenantAccess(user, existing.company_id);

  const customerCount = await customerGroupRepo.countCustomersInGroup(id);
  if (customerCount > 0) {
    throw new BadRequestError(
      `Cannot delete customer group "${existing.group_name}" because ${customerCount} customer(s) are assigned to it`
    );
  }

  await customerGroupRepo.deleteCustomerGroup(id);

  await recordAuditLog({
    action: 'DELETE',
    module: 'customer_groups',
    entityType: 'CustomerGroup',
    entityId: existing.id,
    entityName: `${existing.group_name} (${existing.group_code})`,
    companyId: existing.company_id,
    userId,
    description: `Deleted customer group "${existing.group_name}" (${existing.group_code})`,
    oldData: existing,
    newData: null,
    requestContext,
  });

  return true;
};

