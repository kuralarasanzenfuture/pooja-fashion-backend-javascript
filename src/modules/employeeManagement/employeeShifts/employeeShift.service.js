import { getDatabasePool } from '../../../database/connection.js';
import * as repo from './employeeShift.repository.js';
import { DEFAULT_SHIFTS } from './employeeShift.types.js';
import { toEmployeeShiftDTO, toEmployeeShiftsDTO } from './employeeShift.mapper.js';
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
  normalizeUpperCode,
  generateNextPrefixedCode,
} from '../shared/employeeManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getShifts = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await repo.findShifts({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    shifts: toEmployeeShiftsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllShifts = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rows = await repo.findAllShifts({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toEmployeeShiftsDTO(rows);
};

export const getShiftStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  return repo.getShiftStats(effectiveCompanyId);
};

export const getShiftById = async (id, user = null) => {
  const row = await repo.findShiftById(id);
  if (!row) throw new NotFoundError(`Employee shift with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);
  return toEmployeeShiftDTO(row);
};

export const createShift = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) throw new BadRequestError('company_id is required');

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    const shiftName = data.shift_name.trim();
    const shiftCode = data.shift_code
      ? normalizeUpperCode(data.shift_code)
      : await generateNextPrefixedCode(
          client,
          'employee_shifts',
          'shift_code',
          companyId,
          'SHIFT-',
          3
        );

    if (await repo.existsByCode(companyId, shiftCode, null, client)) {
      throw new ConflictError(`Shift code '${shiftCode}' already exists in this company`);
    }
    if (await repo.existsByName(companyId, shiftName, null, client)) {
      throw new ConflictError(`Shift name '${shiftName}' already exists in this company`);
    }

    const created = await repo.createShift(
      {
        company_id: companyId,
        shift_code: shiftCode,
        shift_name: shiftName,
        start_time: data.start_time,
        end_time: data.end_time,
        break_minutes: data.break_minutes ?? 0,
        grace_minutes: data.grace_minutes ?? 0,
        description: data.description ?? null,
        is_active: data.is_active ?? true,
        created_by: userId,
        updated_by: userId,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'employee_shifts',
      entityType: 'EmployeeShift',
      entityId: created.id,
      entityName: `${created.shift_code} - ${created.shift_name}`,
      companyId: created.company_id,
      userId,
      description: `Created shift ${created.shift_code}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toEmployeeShiftDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const seedDefaultShifts = async (data = {}, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) throw new BadRequestError('company_id is required');

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    const results = [];
    for (const item of DEFAULT_SHIFTS) {
      const existingRes = await client.query(
        `
          SELECT id FROM employee_shifts
          WHERE company_id = $1 AND LOWER(shift_code) = LOWER($2)
          LIMIT 1
        `,
        [companyId, item.shift_code]
      );

      if (existingRes.rowCount > 0) {
        const row = await repo.findShiftById(existingRes.rows[0].id, client);
        results.push(row);
      } else {
        const created = await repo.createShift(
          {
            company_id: companyId,
            ...item,
            created_by: userId,
            updated_by: userId,
          },
          client
        );
        results.push(created);
      }
    }

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'SEED',
      module: 'employee_shifts',
      entityType: 'EmployeeShift',
      entityId: companyId,
      entityName: `Default Shifts (Company ${companyId})`,
      companyId,
      userId,
      description: `Seeded ${results.length} default employee shifts`,
      oldData: null,
      newData: { count: results.length },
      requestContext,
    });

    return toEmployeeShiftsDTO(results);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateShift = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await repo.findShiftById(id, client);
    if (!existing) throw new NotFoundError(`Employee shift with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const payload = { updated_by: userId };

    if (data.shift_code !== undefined) {
      const normalized = normalizeUpperCode(data.shift_code);
      if (await repo.existsByCode(existing.company_id, normalized, id, client)) {
        throw new ConflictError(`Shift code '${normalized}' already exists in this company`);
      }
      payload.shift_code = normalized;
    }

    if (data.shift_name !== undefined) {
      const trimmed = data.shift_name.trim();
      if (await repo.existsByName(existing.company_id, trimmed, id, client)) {
        throw new ConflictError(`Shift name '${trimmed}' already exists in this company`);
      }
      payload.shift_name = trimmed;
    }

    if (data.start_time !== undefined) payload.start_time = data.start_time;
    if (data.end_time !== undefined) payload.end_time = data.end_time;
    if (data.break_minutes !== undefined) payload.break_minutes = data.break_minutes;
    if (data.grace_minutes !== undefined) payload.grace_minutes = data.grace_minutes;
    if (data.description !== undefined) payload.description = data.description;
    if (data.is_active !== undefined) payload.is_active = data.is_active;

    const updated = await repo.updateShift(id, payload, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'employee_shifts',
      entityType: 'EmployeeShift',
      entityId: updated.id,
      entityName: `${updated.shift_code} - ${updated.shift_name}`,
      companyId: updated.company_id,
      userId,
      description: `Updated shift ${updated.shift_code}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toEmployeeShiftDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateShiftStatus = async (id, isActive, userOrId = null, requestContext = null) =>
  updateShift(id, { is_active: isActive }, userOrId, requestContext);

export const deleteShift = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await repo.findShiftById(id, client);
    if (!existing) throw new NotFoundError(`Employee shift with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const referenced = await repo.isShiftReferenced(existing.company_id, id, client);
    if (referenced) {
      throw new ConflictError(
        `Shift "${existing.shift_name}" has shift assignment records and cannot be deleted (deactivate it instead)`
      );
    }

    await repo.deleteShift(existing.company_id, id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'DELETE',
      module: 'employee_shifts',
      entityType: 'EmployeeShift',
      entityId: existing.id,
      entityName: `${existing.shift_code} - ${existing.shift_name}`,
      companyId: existing.company_id,
      userId,
      description: `Deleted shift ${existing.shift_code}`,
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
