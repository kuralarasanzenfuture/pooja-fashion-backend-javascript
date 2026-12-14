import { getDatabasePool } from '../../../database/connection.js';
import * as registerRepo from './posRegister.repository.js';
import { toPosRegisterDTO, toPosRegistersDTO } from './posRegister.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  verifyCompanyExists,
  resolveBranchForCompany,
  verifyStockLocationBelongsToCompany,
  resolveDefaultStockLocation,
  normalizeUpperCode,
  generateNextPrefixedCode,
} from '../shared/pos.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getPosRegisters = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await registerRepo.findPosRegisters({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    registers: toPosRegistersDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllPosRegisters = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rows = await registerRepo.findAllPosRegisters({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toPosRegistersDTO(rows);
};

export const getPosRegisterStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const branchId = query.branch_id || query.branchId || null;
  return registerRepo.getPosRegisterStats(effectiveCompanyId, branchId);
};

export const getPosRegisterById = async (id, user = null) => {
  const row = await registerRepo.findPosRegisterById(id);
  if (!row) throw new NotFoundError(`POS register with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);
  return toPosRegisterDTO(row);
};

export const createPosRegister = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) throw new BadRequestError('company_id is required');

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    const branchId = await resolveBranchForCompany(client, companyId, data.branch_id, user);
    const location = data.stock_location_id
      ? await verifyStockLocationBelongsToCompany(client, data.stock_location_id, companyId)
      : await resolveDefaultStockLocation(client, companyId, branchId);

    if (Number(location.branch_id) !== Number(branchId)) {
      throw new BadRequestError(
        `Stock location "${location.location_name}" belongs to another branch and cannot link to branch #${branchId}`
      );
    }

    const registerCode = data.register_code
      ? normalizeUpperCode(data.register_code)
      : await generateNextPrefixedCode(client, 'pos_registers', 'register_code', companyId, 'POS-', 2);

    const duplicate = await registerRepo.existsByRegisterCode(companyId, branchId, registerCode, null, client);
    if (duplicate) {
      throw new ConflictError(`POS register code '${registerCode}' already exists in this branch`);
    }

    if (data.is_default) {
      await registerRepo.clearDefaultForBranch(companyId, branchId, null, client);
    }

    const created = await registerRepo.createPosRegister(
      {
        company_id: companyId,
        branch_id: branchId,
        stock_location_id: location.id,
        register_code: registerCode,
        register_name: data.register_name.trim(),
        is_active: data.is_active ?? true,
        is_default: Boolean(data.is_default),
        created_by: userId,
        updated_by: userId,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'pos_registers',
      entityType: 'PosRegister',
      entityId: created.id,
      entityName: `${created.register_code} - ${created.register_name}`,
      companyId: created.company_id,
      userId,
      description: `Created POS register ${created.register_code}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toPosRegisterDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updatePosRegister = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await registerRepo.findPosRegisterById(id, client);
    if (!existing) throw new NotFoundError(`POS register with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const payload = { updated_by: userId };

    if (data.register_code !== undefined) {
      const normalized = normalizeUpperCode(data.register_code);
      const dup = await registerRepo.existsByRegisterCode(
        existing.company_id,
        existing.branch_id,
        normalized,
        id,
        client
      );
      if (dup) throw new ConflictError(`POS register code '${normalized}' already exists in this branch`);
      payload.register_code = normalized;
    }

    if (data.register_name !== undefined) payload.register_name = data.register_name.trim();

    if (data.stock_location_id !== undefined) {
      const location = await verifyStockLocationBelongsToCompany(
        client,
        data.stock_location_id,
        existing.company_id
      );
      if (Number(location.branch_id) !== Number(existing.branch_id)) {
        throw new BadRequestError('Stock location must belong to the same branch as the POS register');
      }
      payload.stock_location_id = location.id;
    }

    if (data.is_active !== undefined) payload.is_active = data.is_active;
    if (data.is_default !== undefined) {
      if (data.is_default) {
        await registerRepo.clearDefaultForBranch(existing.company_id, existing.branch_id, id, client);
      }
      payload.is_default = data.is_default;
    }

    const updated = await registerRepo.updatePosRegister(id, payload, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'pos_registers',
      entityType: 'PosRegister',
      entityId: updated.id,
      entityName: `${updated.register_code} - ${updated.register_name}`,
      companyId: updated.company_id,
      userId,
      description: `Updated POS register ${updated.register_code}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toPosRegisterDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updatePosRegisterStatus = async (id, isActive, userOrId = null, requestContext = null) =>
  updatePosRegister(id, { is_active: isActive }, userOrId, requestContext);

export const setDefaultPosRegister = async (id, userOrId = null, requestContext = null) =>
  updatePosRegister(id, { is_default: true }, userOrId, requestContext);

export const deletePosRegister = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await registerRepo.findPosRegisterById(id, client);
    if (!existing) throw new NotFoundError(`POS register with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const referenced = await registerRepo.isPosRegisterReferenced(existing.company_id, id, client);
    if (referenced) {
      throw new ConflictError(
        `POS register ${existing.register_code} has linked sessions or sales and cannot be deleted (deactivate it instead)`
      );
    }

    await registerRepo.deletePosRegister(existing.company_id, id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'DELETE',
      module: 'pos_registers',
      entityType: 'PosRegister',
      entityId: existing.id,
      entityName: `${existing.register_code} - ${existing.register_name}`,
      companyId: existing.company_id,
      userId,
      description: `Deleted POS register ${existing.register_code}`,
      oldData: existing,
      newData: null,
      requestContext,
    });

    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
