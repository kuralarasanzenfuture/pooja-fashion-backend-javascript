import { getDatabasePool } from '../../../database/connection.js';
import * as supplierGroupRepo from './supplierGroup.repository.js';
import { DEFAULT_SUPPLIER_GROUPS } from './supplierGroup.types.js';
import { toSupplierGroupDTO, toSupplierGroupsDTO } from './supplierGroup.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  resolveCompanyScopedActorId,
  normalizeUpperCode,
  verifyCompanyExists,
} from '../shared/supplierManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getSupplierGroups = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await supplierGroupRepo.findSupplierGroups({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });

  return {
    supplier_groups: toSupplierGroupsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllSupplierGroups = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rows = await supplierGroupRepo.findAllSupplierGroups({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toSupplierGroupsDTO(rows);
};

export const getSupplierGroupsByCompanyId = async (companyId, query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, companyId);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required');
  }

  const pool = getPool();
  await verifyCompanyExists(pool, effectiveCompanyId);

  const rows = await supplierGroupRepo.findAllSupplierGroups({
    ...query,
    company_id: effectiveCompanyId,
  });
  return toSupplierGroupsDTO(rows);
};

export const getSupplierGroupStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const stats = await supplierGroupRepo.getSupplierGroupStats(effectiveCompanyId);
  return {
    total: Number(stats?.total || 0),
    active: Number(stats?.active || 0),
    inactive: Number(stats?.inactive || 0),
    max_credit_limit: Number(stats?.max_credit_limit || 0),
  };
};

export const getSupplierGroupById = async (id, user = null) => {
  const row = await supplierGroupRepo.findSupplierGroupById(id);
  if (!row) {
    throw new NotFoundError(`Supplier group with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toSupplierGroupDTO(row);
};

export const checkSupplierGroupCode = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required to check supplier group code');
  }

  const code = normalizeUpperCode(query.group_code);
  const excludeId = query.exclude_id || query.excludeId || null;
  const exists = await supplierGroupRepo.existsByCode(effectiveCompanyId, code, excludeId);
  return {
    exists,
    group_code: code,
    company_id: String(effectiveCompanyId),
    message: exists
      ? `Supplier group code '${code}' already exists`
      : `Supplier group code '${code}' is available`,
  };
};

export const createSupplierGroup = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const effectiveCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required to create a supplier group');
  }

  const pool = getPool();
  await verifyCompanyExists(pool, effectiveCompanyId);

  const groupCode = normalizeUpperCode(data.group_code || data.group_name);
  if (!groupCode) {
    throw new BadRequestError('Valid group_code or group_name is required');
  }

  const duplicate = await supplierGroupRepo.existsByCode(effectiveCompanyId, groupCode);
  if (duplicate) {
    throw new ConflictError(`Supplier group with code '${groupCode}' already exists in this company`);
  }

  const scopedActorId = await resolveCompanyScopedActorId(pool, user, userId, effectiveCompanyId);
  const created = await supplierGroupRepo.createSupplierGroup({
    ...data,
    company_id: effectiveCompanyId,
    group_code: groupCode,
    created_by: scopedActorId,
  });

  await recordAuditLog({
    action: 'CREATE',
    module: 'supplier_groups',
    entityType: 'SupplierGroup',
    entityId: created.id,
    entityName: `${created.group_name} (${created.group_code})`,
    companyId: created.company_id,
    userId,
    description: `Created supplier group "${created.group_name}" (${created.group_code})`,
    oldData: null,
    newData: created,
    requestContext,
  });

  return toSupplierGroupDTO(created);
};

export const seedDefaultSupplierGroups = async (
  companyIdInput,
  userOrId = null,
  requestContext = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const effectiveCompanyId = resolveEffectiveCompanyId(user, companyIdInput);
  if (!effectiveCompanyId) {
    throw new BadRequestError('Company ID is required to seed default supplier groups');
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, effectiveCompanyId);
    const scopedActorId = await resolveCompanyScopedActorId(
      client,
      user,
      userId,
      effectiveCompanyId
    );

    const created = [];
    const skipped = [];

    for (const template of DEFAULT_SUPPLIER_GROUPS) {
      const exists = await supplierGroupRepo.existsByCode(
        effectiveCompanyId,
        template.group_code,
        null,
        client
      );
      if (exists) {
        skipped.push(template.group_code);
        continue;
      }

      const row = await supplierGroupRepo.createSupplierGroup(
        {
          ...template,
          company_id: effectiveCompanyId,
          created_by: scopedActorId,
        },
        client
      );
      created.push(toSupplierGroupDTO(row));
    }

    await client.query('COMMIT');

    if (created.length > 0) {
      await recordAuditLog({
        action: 'CREATE',
        module: 'supplier_groups',
        entityType: 'SupplierGroup',
        entityId: Number(created[0].id),
        entityName: `Seeded ${created.length} default supplier group(s)`,
        companyId: effectiveCompanyId,
        userId,
        description: `Seeded default supplier groups (${created.map((g) => g.group_code).join(', ')})`,
        oldData: null,
        newData: { created: created.map((g) => g.group_code), skipped },
        requestContext,
      });
    }

    return {
      seeded_count: created.length,
      skipped_count: skipped.length,
      skipped,
      supplier_groups: created,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateSupplierGroup = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await supplierGroupRepo.findSupplierGroupById(id);
  if (!existing) {
    throw new NotFoundError(`Supplier group with ID ${id} not found`);
  }

  assertTenantAccess(user, existing.company_id);

  let normalizedCode;
  if (data.group_code !== undefined) {
    normalizedCode = normalizeUpperCode(data.group_code);
    if (!normalizedCode) {
      throw new BadRequestError('Group code cannot be empty');
    }
    const duplicate = await supplierGroupRepo.existsByCode(
      existing.company_id,
      normalizedCode,
      id
    );
    if (duplicate) {
      throw new ConflictError(`Supplier group with code '${normalizedCode}' already exists in this company`);
    }
  }

  const pool = getPool();
  const scopedActorId = await resolveCompanyScopedActorId(pool, user, userId, existing.company_id);

  const updated = await supplierGroupRepo.updateSupplierGroup(id, {
    ...data,
    ...(normalizedCode !== undefined ? { group_code: normalizedCode } : {}),
    updated_by: scopedActorId,
  });

  await recordAuditLog({
    action: 'UPDATE',
    module: 'supplier_groups',
    entityType: 'SupplierGroup',
    entityId: updated.id,
    entityName: `${updated.group_name} (${updated.group_code})`,
    companyId: updated.company_id,
    userId,
    description: `Updated supplier group "${updated.group_name}" (${updated.group_code})`,
    oldData: existing,
    newData: updated,
    requestContext,
  });

  return toSupplierGroupDTO(updated);
};

export const updateSupplierGroupStatus = async (
  id,
  isActive,
  userOrId = null,
  requestContext = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await supplierGroupRepo.findSupplierGroupById(id);
  if (!existing) {
    throw new NotFoundError(`Supplier group with ID ${id} not found`);
  }

  assertTenantAccess(user, existing.company_id);

  const pool = getPool();
  const scopedActorId = await resolveCompanyScopedActorId(pool, user, userId, existing.company_id);
  const updated = await supplierGroupRepo.updateSupplierGroupStatus(id, isActive, scopedActorId);

  await recordAuditLog({
    action: isActive ? 'ACTIVATE' : 'DEACTIVATE',
    module: 'supplier_groups',
    entityType: 'SupplierGroup',
    entityId: updated.id,
    entityName: `${updated.group_name} (${updated.group_code})`,
    companyId: updated.company_id,
    userId,
    description: `${isActive ? 'Activated' : 'Deactivated'} supplier group "${updated.group_name}"`,
    oldData: existing,
    newData: updated,
    requestContext,
  });

  return toSupplierGroupDTO(updated);
};

export const deleteSupplierGroup = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await supplierGroupRepo.findSupplierGroupById(id);
  if (!existing) {
    throw new NotFoundError(`Supplier group with ID ${id} not found`);
  }

  assertTenantAccess(user, existing.company_id);

  const supplierCount = await supplierGroupRepo.countSuppliersInGroup(id);
  if (supplierCount > 0) {
    throw new BadRequestError(
      `Cannot delete supplier group "${existing.group_name}" because ${supplierCount} supplier(s) are assigned to it`
    );
  }

  await supplierGroupRepo.deleteSupplierGroup(id);

  await recordAuditLog({
    action: 'DELETE',
    module: 'supplier_groups',
    entityType: 'SupplierGroup',
    entityId: existing.id,
    entityName: `${existing.group_name} (${existing.group_code})`,
    companyId: existing.company_id,
    userId,
    description: `Deleted supplier group "${existing.group_name}" (${existing.group_code})`,
    oldData: existing,
    newData: null,
    requestContext,
  });

  return true;
};

