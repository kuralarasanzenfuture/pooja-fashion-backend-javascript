import { getDatabasePool } from '../../../database/connection.js';
import * as locationRepo from './stockLocation.repository.js';
import { DEFAULT_STOCK_LOCATIONS } from './stockLocation.types.js';
import { toStockLocationDTO, toStockLocationsDTO } from './stockLocation.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  resolveBranchForCompany,
  verifyCompanyExists,
  normalizeUpperCode,
  generateNextPrefixedCode,
} from '../shared/stockManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getStockLocations = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await locationRepo.findStockLocations({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    locations: toStockLocationsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllStockLocations = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rows = await locationRepo.findAllStockLocations({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toStockLocationsDTO(rows);
};

export const getStockLocationsByBranch = async (branchId, query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const pool = getPool();
  const branchRes = await pool.query('SELECT id, company_id FROM branches WHERE id = $1', [branchId]);
  if (branchRes.rowCount === 0) {
    throw new NotFoundError(`Branch with ID ${branchId} not found`);
  }
  const branchCompanyId = Number(branchRes.rows[0].company_id);
  assertTenantAccess(user, branchCompanyId);
  if (effectiveCompanyId !== null && effectiveCompanyId !== branchCompanyId) {
    throw new BadRequestError(`Branch ${branchId} does not belong to company ${effectiveCompanyId}`);
  }

  const rows = await locationRepo.findAllStockLocations({
    company_id: branchCompanyId,
    branch_id: Number(branchId),
  });
  return toStockLocationsDTO(rows);
};

export const getStockLocationStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const stats = await locationRepo.findStockLocationStats(effectiveCompanyId, query.branch_id || null);
  return {
    total_locations: Number(stats.total_locations || 0),
    active_locations: Number(stats.active_locations || 0),
    inactive_locations: Number(stats.inactive_locations || 0),
    shop_locations: Number(stats.shop_locations || 0),
    warehouse_locations: Number(stats.warehouse_locations || 0),
    damaged_locations: Number(stats.damaged_locations || 0),
  };
};

export const getStockLocationById = async (id, user = null) => {
  const row = await locationRepo.findStockLocationById(id);
  if (!row) {
    throw new NotFoundError(`Stock location with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toStockLocationDTO(row);
};

export const createStockLocation = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) {
    throw new BadRequestError('Company ID is required to create a stock location');
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    const branchId = await resolveBranchForCompany(client, companyId, data.branch_id, user);

    let locationCode;
    if (data.location_code) {
      locationCode = normalizeUpperCode(data.location_code);
      const duplicate = await locationRepo.existsByCode(companyId, branchId, locationCode, null, client);
      if (duplicate) {
        throw new ConflictError(
          `Stock location code '${locationCode}' already exists in branch #${branchId}`
        );
      }
    } else {
      locationCode = await generateNextPrefixedCode(
        client,
        'stock_locations',
        'location_code',
        companyId,
        'LOC-',
        3
      );
    }

    const isActive = data.is_active !== undefined ? Boolean(data.is_active) : true;
    const isDefault = isActive ? Boolean(data.is_default) : false;

    if (isDefault) {
      await locationRepo.clearDefaultInBranch(companyId, branchId, null, client);
    }

    const created = await locationRepo.createStockLocation(
      {
        ...data,
        company_id: companyId,
        branch_id: branchId,
        location_code: locationCode,
        is_default: isDefault,
        is_active: isActive,
        created_by: userId,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'stock_locations',
      entityType: 'StockLocation',
      entityId: created.id,
      entityName: `${created.location_code} - ${created.location_name}`,
      companyId: created.company_id,
      userId,
      description: `Created stock location ${created.location_code} (${created.location_type}) in branch #${created.branch_id}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toStockLocationDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const seedDefaultStockLocations = async (
  data = {},
  userOrId = null,
  requestContext = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) {
    throw new BadRequestError('Company ID is required to seed default stock locations');
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);
    const branchId = await resolveBranchForCompany(client, companyId, data.branch_id, user);

    const created = [];
    const skipped = [];

    for (const tpl of DEFAULT_STOCK_LOCATIONS) {
      const exists = await locationRepo.existsByCode(
        companyId,
        branchId,
        tpl.location_code,
        null,
        client
      );
      if (exists) {
        skipped.push(tpl.location_code);
        continue;
      }

      if (tpl.is_default) {
        await locationRepo.clearDefaultInBranch(companyId, branchId, null, client);
      }

      const row = await locationRepo.createStockLocation(
        {
          ...tpl,
          company_id: companyId,
          branch_id: branchId,
          created_by: userId,
        },
        client
      );
      created.push(toStockLocationDTO(row));
    }

    await client.query('COMMIT');

    if (created.length > 0) {
      await recordAuditLog({
        action: 'CREATE',
        module: 'stock_locations',
        entityType: 'StockLocation',
        entityId: Number(created[0].id),
        entityName: `Seeded ${created.length} default stock location(s)`,
        companyId,
        userId,
        description: `Seeded stock locations (${created.map((l) => l.location_code).join(', ')}) for branch #${branchId}`,
        oldData: null,
        newData: { created: created.map((l) => l.location_code), skipped },
        requestContext,
      });
    }

    return {
      seeded_count: created.length,
      skipped_count: skipped.length,
      skipped,
      locations: created,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateStockLocation = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await locationRepo.findStockLocationById(id);
  if (!existing) {
    throw new NotFoundError(`Stock location with ID ${id} not found`);
  }
  assertTenantAccess(user, existing.company_id);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    let normalizedCode;
    if (data.location_code !== undefined) {
      normalizedCode = normalizeUpperCode(data.location_code);
      const duplicate = await locationRepo.existsByCode(
        existing.company_id,
        existing.branch_id,
        normalizedCode,
        id,
        client
      );
      if (duplicate) {
        throw new ConflictError(
          `Stock location code '${normalizedCode}' already exists in branch #${existing.branch_id}`
        );
      }
    }

    const nextActive = data.is_active !== undefined ? Boolean(data.is_active) : existing.is_active;
    const nextDefault = nextActive
      ? data.is_default !== undefined
        ? Boolean(data.is_default)
        : existing.is_default
      : false;

    if (nextDefault) {
      await locationRepo.clearDefaultInBranch(existing.company_id, existing.branch_id, id, client);
    }

    const updated = await locationRepo.updateStockLocation(
      id,
      {
        ...data,
        ...(normalizedCode !== undefined ? { location_code: normalizedCode } : {}),
        is_default: nextDefault,
        is_active: nextActive,
        updated_by: userId,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'stock_locations',
      entityType: 'StockLocation',
      entityId: id,
      entityName: `${updated.location_code} - ${updated.location_name}`,
      companyId: existing.company_id,
      userId,
      description: `Updated stock location ${updated.location_code}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toStockLocationDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const setDefaultStockLocation = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await locationRepo.findStockLocationById(id);
  if (!existing) {
    throw new NotFoundError(`Stock location with ID ${id} not found`);
  }
  assertTenantAccess(user, existing.company_id);

  if (!existing.is_active) {
    throw new BadRequestError('An inactive stock location cannot be set as default');
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await locationRepo.clearDefaultInBranch(existing.company_id, existing.branch_id, id, client);
    const updated = await locationRepo.updateStockLocation(
      id,
      { is_default: true, updated_by: userId },
      client
    );
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'stock_locations',
      entityType: 'StockLocation',
      entityId: id,
      entityName: `${updated.location_code} (default)`,
      companyId: existing.company_id,
      userId,
      description: `Set stock location ${updated.location_code} as default for branch #${updated.branch_id}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toStockLocationDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateStockLocationStatus = async (id, isActive, userOrId = null, requestContext = null) => {
  return updateStockLocation(id, { is_active: Boolean(isActive) }, userOrId, requestContext);
};

export const deleteStockLocation = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await locationRepo.findStockLocationById(id);
  if (!existing) {
    throw new NotFoundError(`Stock location with ID ${id} not found`);
  }
  assertTenantAccess(user, existing.company_id);

  const isLinked = await locationRepo.hasLinkedStockActivity(existing.company_id, existing.id);
  if (isLinked) {
    throw new ConflictError(
      'Cannot delete stock location because it has inventory balances, movements, receipts, or transfers'
    );
  }

  await locationRepo.deleteStockLocation(id);

  await recordAuditLog({
    action: 'DELETE',
    module: 'stock_locations',
    entityType: 'StockLocation',
    entityId: id,
    entityName: `${existing.location_code} - ${existing.location_name}`,
    companyId: existing.company_id,
    userId,
    description: `Deleted stock location ${existing.location_code}`,
    oldData: existing,
    newData: null,
    requestContext,
  });

  return true;
};
