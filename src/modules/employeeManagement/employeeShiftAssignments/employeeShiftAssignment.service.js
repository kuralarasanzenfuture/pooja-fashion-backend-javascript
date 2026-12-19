import { getDatabasePool } from '../../../database/connection.js';
import * as repo from './employeeShiftAssignment.repository.js';
import {
  toShiftAssignmentDTO,
  toShiftAssignmentsDTO,
} from './employeeShiftAssignment.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  verifyEmployeeInCompany,
  verifyBranchInCompany,
  verifyShiftInCompany,
  formatDateOnly,
  previousDateOnly,
} from '../shared/employeeManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getShiftAssignments = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await repo.findShiftAssignments({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    shift_assignments: toShiftAssignmentsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllShiftAssignments = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rows = await repo.findAllShiftAssignments({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toShiftAssignmentsDTO(rows);
};

export const getShiftAssignmentStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  return repo.getShiftAssignmentStats(effectiveCompanyId);
};

export const getShiftAssignmentsByEmployee = async (employeeId, user = null) => {
  const pool = getPool();
  const employee = await verifyEmployeeInCompany(pool, employeeId);
  assertTenantAccess(user, employee.company_id);

  const rows = await repo.findShiftAssignmentsByEmployeeId(employee.company_id, employee.id, pool);
  return toShiftAssignmentsDTO(rows);
};

export const getShiftAssignmentsByShift = async (shiftId, user = null) => {
  const pool = getPool();
  const shift = await verifyShiftInCompany(pool, shiftId);
  assertTenantAccess(user, shift.company_id);

  const rows = await repo.findShiftAssignmentsByShiftId(shift.company_id, shift.id, pool);
  return toShiftAssignmentsDTO(rows);
};

export const getShiftAssignmentById = async (id, user = null) => {
  const row = await repo.findShiftAssignmentById(id);
  if (!row) throw new NotFoundError(`Shift assignment with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);
  return toShiftAssignmentDTO(row);
};

export const createShiftAssignment = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const employee = await verifyEmployeeInCompany(client, data.employee_id, requestedCompanyId);
    assertTenantAccess(user, employee.company_id);
    const companyId = Number(employee.company_id);

    await verifyBranchInCompany(client, data.branch_id, companyId);
    const status = data.assignment_status ?? 'active';
    await verifyShiftInCompany(client, data.shift_id, companyId, {
      requireActive: status === 'active',
    });

    if (data.close_previous === true && status === 'active') {
      const prevEnd = previousDateOnly(data.effective_from);
      await repo.closePreviousActiveShiftAssignments(
        companyId,
        employee.id,
        prevEnd,
        data.effective_from,
        client
      );
    }

    const created = await repo.createShiftAssignment(
      {
        company_id: companyId,
        employee_id: employee.id,
        branch_id: data.branch_id,
        shift_id: data.shift_id,
        effective_from: data.effective_from,
        effective_to: data.effective_to ?? null,
        assignment_status: status,
        assigned_by: userId,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'employee_shift_assignments',
      entityType: 'EmployeeShiftAssignment',
      entityId: created.id,
      entityName: `${created.employee_code} -> ${created.shift_code} (${created.branch_code})`,
      companyId: created.company_id,
      userId,
      description: `Assigned employee #${created.employee_id} to shift #${created.shift_id}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toShiftAssignmentDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateShiftAssignment = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await repo.findShiftAssignmentById(id, client);
    if (!existing) throw new NotFoundError(`Shift assignment with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const companyId = Number(existing.company_id);
    if (data.branch_id !== undefined) {
      await verifyBranchInCompany(client, data.branch_id, companyId);
    }

    const nextStatus = data.assignment_status ?? existing.assignment_status;
    if (data.shift_id !== undefined) {
      await verifyShiftInCompany(client, data.shift_id, companyId, {
        requireActive: nextStatus === 'active',
      });
    }

    const nextFrom = data.effective_from ?? formatDateOnly(existing.effective_from);
    const nextTo =
      data.effective_to !== undefined ? data.effective_to : formatDateOnly(existing.effective_to);
    if (nextFrom && nextTo && nextTo < nextFrom) {
      throw new BadRequestError('effective_to must be on or after effective_from');
    }

    const updated = await repo.updateShiftAssignment(
      id,
      {
        ...(data.branch_id !== undefined ? { branch_id: data.branch_id } : {}),
        ...(data.shift_id !== undefined ? { shift_id: data.shift_id } : {}),
        ...(data.effective_from !== undefined ? { effective_from: data.effective_from } : {}),
        ...(data.effective_to !== undefined ? { effective_to: data.effective_to } : {}),
        assignment_status: nextStatus,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'employee_shift_assignments',
      entityType: 'EmployeeShiftAssignment',
      entityId: updated.id,
      entityName: `${updated.employee_code} -> ${updated.shift_code} (${updated.branch_code})`,
      companyId: updated.company_id,
      userId,
      description: `Updated shift assignment #${updated.id}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toShiftAssignmentDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateShiftAssignmentStatus = async (
  id,
  { assignment_status, effective_to },
  userOrId = null,
  requestContext = null
) => {
  const payload = { assignment_status };
  if (effective_to !== undefined) payload.effective_to = effective_to;
  return updateShiftAssignment(id, payload, userOrId, requestContext);
};

export const deleteShiftAssignment = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await repo.findShiftAssignmentById(id, client);
    if (!existing) throw new NotFoundError(`Shift assignment with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    await repo.deleteShiftAssignment(existing.company_id, id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'DELETE',
      module: 'employee_shift_assignments',
      entityType: 'EmployeeShiftAssignment',
      entityId: existing.id,
      entityName: `${existing.employee_code} -> ${existing.shift_code} (${existing.branch_code})`,
      companyId: existing.company_id,
      userId,
      description: `Deleted shift assignment #${existing.id}`,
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
