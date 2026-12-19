import { getDatabasePool } from '../../../database/connection.js';
import * as desigRepo from './employeeDesignation.repository.js';
import * as deptRepo from '../departments/department.repository.js';
import { DEFAULT_DEPARTMENTS } from '../departments/department.types.js';
import { DEFAULT_DESIGNATIONS } from './employeeDesignation.types.js';
import {
  toEmployeeDesignationDTO,
  toEmployeeDesignationsDTO,
} from './employeeDesignation.mapper.js';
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
  verifyDepartmentInCompany,
  normalizeUpperCode,
  generateNextPrefixedCode,
} from '../shared/employeeManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getDesignations = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await desigRepo.findDesignations({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    designations: toEmployeeDesignationsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllDesignations = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rows = await desigRepo.findAllDesignations({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toEmployeeDesignationsDTO(rows);
};

export const getDesignationsByDepartment = async (departmentId, user = null) => {
  const pool = getPool();
  const dept = await verifyDepartmentInCompany(pool, departmentId);
  assertTenantAccess(user, dept.company_id);

  const rows = await desigRepo.findDesignationsByDepartment(dept.company_id, dept.id);
  return toEmployeeDesignationsDTO(rows);
};

export const getDesignationStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  return desigRepo.getDesignationStats(effectiveCompanyId);
};

export const getDesignationById = async (id, user = null) => {
  const row = await desigRepo.findDesignationById(id);
  if (!row) throw new NotFoundError(`Employee designation with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);
  return toEmployeeDesignationDTO(row);
};

export const createDesignation = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) throw new BadRequestError('company_id is required');

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    let departmentId = null;
    if (data.department_id !== undefined && data.department_id !== null) {
      const dept = await verifyDepartmentInCompany(client, data.department_id, companyId);
      departmentId = Number(dept.id);
    }

    const designationName = data.designation_name.trim();
    const designationCode = data.designation_code
      ? normalizeUpperCode(data.designation_code)
      : await generateNextPrefixedCode(
          client,
          'employee_designations',
          'designation_code',
          companyId,
          'DESIG-',
          3
        );

    if (await desigRepo.existsByCode(companyId, designationCode, null, client)) {
      throw new ConflictError(`Designation code '${designationCode}' already exists in this company`);
    }
    if (await desigRepo.existsByName(companyId, designationName, null, client)) {
      throw new ConflictError(`Designation name '${designationName}' already exists in this company`);
    }

    const created = await desigRepo.createDesignation(
      {
        company_id: companyId,
        department_id: departmentId,
        designation_code: designationCode,
        designation_name: designationName,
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
      module: 'employee_designations',
      entityType: 'EmployeeDesignation',
      entityId: created.id,
      entityName: `${created.designation_code} - ${created.designation_name}`,
      companyId: created.company_id,
      userId,
      description: `Created designation ${created.designation_code} (${created.designation_name})`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toEmployeeDesignationDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const seedDefaultDesignations = async (data = {}, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) throw new BadRequestError('company_id is required');

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    // Ensure default departments exist so every designation cleanly links to its department
    const deptByCode = new Map();
    for (const defDept of DEFAULT_DEPARTMENTS) {
      const existingDeptRes = await client.query(
        `
          SELECT id, department_code FROM departments
          WHERE company_id = $1 AND LOWER(department_code) = LOWER($2)
          LIMIT 1
        `,
        [companyId, defDept.department_code]
      );
      if (existingDeptRes.rowCount > 0) {
        deptByCode.set(defDept.department_code, Number(existingDeptRes.rows[0].id));
      } else {
        const createdDept = await deptRepo.createDepartment(
          {
            company_id: companyId,
            ...defDept,
            created_by: userId,
            updated_by: userId,
          },
          client
        );
        deptByCode.set(defDept.department_code, Number(createdDept.id));
      }
    }

    const newlyCreated = [];
    for (const def of DEFAULT_DESIGNATIONS) {
      const deptId = deptByCode.get(def.department_code) ?? null;
      const codeExists = await desigRepo.existsByCode(companyId, def.designation_code, null, client);
      const nameExists = await desigRepo.existsByName(companyId, def.designation_name, null, client);
      if (!codeExists && !nameExists) {
        const row = await desigRepo.createDesignation(
          {
            company_id: companyId,
            department_id: deptId,
            designation_code: def.designation_code,
            designation_name: def.designation_name,
            description: def.description,
            is_active: def.is_active,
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
        module: 'employee_designations',
        entityType: 'EmployeeDesignation',
        entityId: newlyCreated[0].id,
        entityName: 'Default Employee Designations',
        companyId,
        userId,
        description: `Seeded ${newlyCreated.length} default designations (MANAGER, CASHIER, SALES-EXEC, STORE-KEEPER, ACCOUNTANT, SUPERVISOR)`,
        oldData: null,
        newData: newlyCreated,
        requestContext,
      });
    }

    const allRows = await desigRepo.findAllDesignations({ company_id: companyId });
    return toEmployeeDesignationsDTO(allRows);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateDesignation = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await desigRepo.findDesignationById(id, client);
    if (!existing) throw new NotFoundError(`Employee designation with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const payload = { updated_by: userId };

    if (data.department_id !== undefined) {
      if (data.department_id === null) {
        payload.department_id = null;
      } else {
        const dept = await verifyDepartmentInCompany(
          client,
          data.department_id,
          existing.company_id
        );
        payload.department_id = Number(dept.id);
      }
    }

    if (data.designation_code !== undefined) {
      const normalized = normalizeUpperCode(data.designation_code);
      if (await desigRepo.existsByCode(existing.company_id, normalized, id, client)) {
        throw new ConflictError(`Designation code '${normalized}' already exists in this company`);
      }
      payload.designation_code = normalized;
    }

    if (data.designation_name !== undefined) {
      const trimmed = data.designation_name.trim();
      if (await desigRepo.existsByName(existing.company_id, trimmed, id, client)) {
        throw new ConflictError(`Designation name '${trimmed}' already exists in this company`);
      }
      payload.designation_name = trimmed;
    }

    if (data.description !== undefined) payload.description = data.description;
    if (data.is_active !== undefined) payload.is_active = data.is_active;

    const updated = await desigRepo.updateDesignation(id, payload, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'employee_designations',
      entityType: 'EmployeeDesignation',
      entityId: updated.id,
      entityName: `${updated.designation_code} - ${updated.designation_name}`,
      companyId: updated.company_id,
      userId,
      description: `Updated designation ${updated.designation_code}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toEmployeeDesignationDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateDesignationStatus = async (id, isActive, userOrId = null, requestContext = null) =>
  updateDesignation(id, { is_active: isActive }, userOrId, requestContext);

export const deleteDesignation = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await desigRepo.findDesignationById(id, client);
    if (!existing) throw new NotFoundError(`Employee designation with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const referenced = await desigRepo.isDesignationReferenced(
      existing.company_id,
      existing.designation_name,
      client,
      id
    );
    if (referenced) {
      throw new ConflictError(
        `Designation "${existing.designation_name}" is currently assigned to one or more employees and cannot be deleted`
      );
    }

    await desigRepo.deleteDesignation(existing.company_id, id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'DELETE',
      module: 'employee_designations',
      entityType: 'EmployeeDesignation',
      entityId: existing.id,
      entityName: `${existing.designation_code} - ${existing.designation_name}`,
      companyId: existing.company_id,
      userId,
      description: `Deleted designation ${existing.designation_code}`,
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
