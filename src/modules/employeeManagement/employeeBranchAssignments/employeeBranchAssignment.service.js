import { getDatabasePool } from '../../../database/connection.js';
import * as repo from './employeeBranchAssignment.repository.js';
import { toBranchAssignmentDTO, toBranchAssignmentsDTO } from './employeeBranchAssignment.mapper.js';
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
  formatDateOnly,
} from '../shared/employeeManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getBranchAssignments = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await repo.findAssignments({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    branch_assignments: toBranchAssignmentsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllBranchAssignments = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rows = await repo.findAllAssignments({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toBranchAssignmentsDTO(rows);
};

export const getBranchAssignmentsByEmployee = async (employeeId, user = null) => {
  const pool = getPool();
  const employee = await verifyEmployeeInCompany(pool, employeeId);
  assertTenantAccess(user, employee.company_id);

  const rows = await repo.findAssignmentsByEmployeeId(employee.company_id, employee.id, pool);
  return toBranchAssignmentsDTO(rows);
};

export const getBranchAssignmentById = async (id, user = null) => {
  const row = await repo.findAssignmentById(id);
  if (!row) throw new NotFoundError(`Branch assignment with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);
  return toBranchAssignmentDTO(row);
};

export const createBranchAssignment = async (data, userOrId = null, requestContext = null) => {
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
    const isPrimary = status === 'active' && Boolean(data.is_primary);
    if (isPrimary) {
      await repo.clearPrimaryBranch(companyId, employee.id, null, client);
    }

    const created = await repo.createAssignment(
      {
        company_id: companyId,
        employee_id: employee.id,
        branch_id: data.branch_id,
        is_primary: isPrimary,
        effective_from: data.effective_from,
        effective_to: data.effective_to ?? null,
        assignment_status: status,
        created_by: userId,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'employee_branch_assignments',
      entityType: 'EmployeeBranchAssignment',
      entityId: created.id,
      entityName: `${created.employee_code} -> ${created.branch_code}`,
      companyId: created.company_id,
      userId,
      description: `Assigned employee #${created.employee_id} to branch #${created.branch_id}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toBranchAssignmentDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateBranchAssignment = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await repo.findAssignmentById(id, client);
    if (!existing) throw new NotFoundError(`Branch assignment with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const companyId = Number(existing.company_id);
    if (data.branch_id !== undefined) {
      await verifyBranchInCompany(client, data.branch_id, companyId);
    }

    const nextFrom = data.effective_from ?? formatDateOnly(existing.effective_from);
    const nextTo =
      data.effective_to !== undefined ? data.effective_to : formatDateOnly(existing.effective_to);
    if (nextFrom && nextTo && nextTo < nextFrom) {
      throw new BadRequestError('effective_to must be on or after effective_from');
    }

    const nextStatus = data.assignment_status ?? existing.assignment_status;
    let nextPrimary = data.is_primary !== undefined ? Boolean(data.is_primary) : existing.is_primary;
    if (nextStatus !== 'active') {
      nextPrimary = false;
    }
    if (nextPrimary && nextStatus === 'active') {
      await repo.clearPrimaryBranch(companyId, existing.employee_id, id, client);
    }

    const updated = await repo.updateAssignment(
      id,
      {
        ...(data.branch_id !== undefined ? { branch_id: data.branch_id } : {}),
        ...(data.effective_from !== undefined ? { effective_from: data.effective_from } : {}),
        ...(data.effective_to !== undefined ? { effective_to: data.effective_to } : {}),
        assignment_status: nextStatus,
        is_primary: nextPrimary,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'employee_branch_assignments',
      entityType: 'EmployeeBranchAssignment',
      entityId: updated.id,
      entityName: `${updated.employee_code} -> ${updated.branch_code}`,
      companyId: updated.company_id,
      userId,
      description: `Updated branch assignment #${updated.id}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toBranchAssignmentDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const setPrimaryBranchAssignment = async (id, userOrId = null, requestContext = null) =>
  updateBranchAssignment(id, { is_primary: true, assignment_status: 'active' }, userOrId, requestContext);

export const updateBranchAssignmentStatus = async (
  id,
  { assignment_status, effective_to },
  userOrId = null,
  requestContext = null
) => {
  const payload = { assignment_status };
  if (effective_to !== undefined) payload.effective_to = effective_to;
  return updateBranchAssignment(id, payload, userOrId, requestContext);
};

export const deleteBranchAssignment = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await repo.findAssignmentById(id, client);
    if (!existing) throw new NotFoundError(`Branch assignment with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    await repo.deleteAssignment(existing.company_id, id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'DELETE',
      module: 'employee_branch_assignments',
      entityType: 'EmployeeBranchAssignment',
      entityId: existing.id,
      entityName: `${existing.employee_code} -> ${existing.branch_code}`,
      companyId: existing.company_id,
      userId,
      description: `Deleted branch assignment #${existing.id}`,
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
