import { getDatabasePool } from '../../../database/connection.js';
import * as deptRepo from './department.repository.js';
import { DEFAULT_DEPARTMENTS } from './department.types.js';
import { toDepartmentDTO, toDepartmentsDTO } from './department.mapper.js';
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

export const getDepartments = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await deptRepo.findDepartments({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    departments: toDepartmentsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllDepartments = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rows = await deptRepo.findAllDepartments({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toDepartmentsDTO(rows);
};

export const getDepartmentStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  return deptRepo.getDepartmentStats(effectiveCompanyId);
};

export const getDepartmentById = async (id, user = null) => {
  const row = await deptRepo.findDepartmentById(id);
  if (!row) throw new NotFoundError(`Department with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);
  return toDepartmentDTO(row);
};

export const createDepartment = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) throw new BadRequestError('company_id is required');

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    const departmentName = data.department_name.trim();
    const departmentCode = data.department_code
      ? normalizeUpperCode(data.department_code)
      : await generateNextPrefixedCode(client, 'departments', 'department_code', companyId, 'DEPT-', 3);

    if (await deptRepo.existsByCode(companyId, departmentCode, null, client)) {
      throw new ConflictError(`Department code '${departmentCode}' already exists in this company`);
    }
    if (await deptRepo.existsByName(companyId, departmentName, null, client)) {
      throw new ConflictError(`Department name '${departmentName}' already exists in this company`);
    }

    const created = await deptRepo.createDepartment(
      {
        company_id: companyId,
        department_code: departmentCode,
        department_name: departmentName,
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
      module: 'departments',
      entityType: 'Department',
      entityId: created.id,
      entityName: `${created.department_code} - ${created.department_name}`,
      companyId: created.company_id,
      userId,
      description: `Created department ${created.department_code} (${created.department_name})`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toDepartmentDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const seedDefaultDepartments = async (data = {}, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) throw new BadRequestError('company_id is required');

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    const newlyCreated = [];
    for (const def of DEFAULT_DEPARTMENTS) {
      const codeExists = await deptRepo.existsByCode(companyId, def.department_code, null, client);
      const nameExists = await deptRepo.existsByName(companyId, def.department_name, null, client);
      if (!codeExists && !nameExists) {
        const row = await deptRepo.createDepartment(
          {
            company_id: companyId,
            ...def,
            created_by: userId,
            updated_by: userId,
          },
          client
        );
        newlyCreated.push(row);
      }
    }

    await client.query('COMMIT');

    if (newlyCreated.length > 0) {
      await recordAuditLog({
        action: 'CREATE',
        module: 'departments',
        entityType: 'Department',
        entityId: newlyCreated[0].id,
        entityName: 'Default Store Departments',
        companyId,
        userId,
        description: `Seeded ${newlyCreated.length} default departments (SALES, BILLING, INVENTORY, ACCOUNTS, ADMIN)`,
        oldData: null,
        newData: newlyCreated,
        requestContext,
      });
    }

    const allRows = await deptRepo.findAllDepartments({ company_id: companyId });
    return toDepartmentsDTO(allRows);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateDepartment = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await deptRepo.findDepartmentById(id, client);
    if (!existing) throw new NotFoundError(`Department with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const payload = { updated_by: userId };

    if (data.department_code !== undefined) {
      const normalized = normalizeUpperCode(data.department_code);
      if (await deptRepo.existsByCode(existing.company_id, normalized, id, client)) {
        throw new ConflictError(`Department code '${normalized}' already exists in this company`);
      }
      payload.department_code = normalized;
    }

    if (data.department_name !== undefined) {
      const trimmed = data.department_name.trim();
      if (await deptRepo.existsByName(existing.company_id, trimmed, id, client)) {
        throw new ConflictError(`Department name '${trimmed}' already exists in this company`);
      }
      payload.department_name = trimmed;
    }

    if (data.description !== undefined) payload.description = data.description;
    if (data.is_active !== undefined) payload.is_active = data.is_active;

    const updated = await deptRepo.updateDepartment(id, payload, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'departments',
      entityType: 'Department',
      entityId: updated.id,
      entityName: `${updated.department_code} - ${updated.department_name}`,
      companyId: updated.company_id,
      userId,
      description: `Updated department ${updated.department_code}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toDepartmentDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateDepartmentStatus = async (id, isActive, userOrId = null, requestContext = null) =>
  updateDepartment(id, { is_active: isActive }, userOrId, requestContext);

export const deleteDepartment = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await deptRepo.findDepartmentById(id, client);
    if (!existing) throw new NotFoundError(`Department with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const referenced = await deptRepo.isDepartmentReferenced(
      existing.company_id,
      id,
      existing.department_name,
      client
    );
    if (referenced) {
      throw new ConflictError(
        `Department "${existing.department_name}" is referenced by designations or employees and cannot be deleted (deactivate it instead)`
      );
    }

    await deptRepo.deleteDepartment(existing.company_id, id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'DELETE',
      module: 'departments',
      entityType: 'Department',
      entityId: existing.id,
      entityName: `${existing.department_code} - ${existing.department_name}`,
      companyId: existing.company_id,
      userId,
      description: `Deleted department ${existing.department_code}`,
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
