import { getDatabasePool } from '../../../database/connection.js';
import * as repo from './employeeEmergencyContact.repository.js';
import { toEmergencyContactDTO, toEmergencyContactsDTO } from './employeeEmergencyContact.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  verifyEmployeeInCompany,
} from '../shared/employeeManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getEmergencyContacts = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await repo.findContacts({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    emergency_contacts: toEmergencyContactsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllEmergencyContacts = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rows = await repo.findAllContacts({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toEmergencyContactsDTO(rows);
};

export const getEmergencyContactsByEmployee = async (employeeId, user = null) => {
  const pool = getPool();
  const employee = await verifyEmployeeInCompany(pool, employeeId);
  assertTenantAccess(user, employee.company_id);

  const rows = await repo.findContactsByEmployeeId(employee.company_id, employee.id, pool);
  return toEmergencyContactsDTO(rows);
};

export const getEmergencyContactById = async (id, user = null) => {
  const row = await repo.findContactById(id);
  if (!row) throw new NotFoundError(`Emergency contact with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);
  return toEmergencyContactDTO(row);
};

export const createEmergencyContact = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const employee = await verifyEmployeeInCompany(client, data.employee_id, requestedCompanyId);
    assertTenantAccess(user, employee.company_id);
    const companyId = Number(employee.company_id);

    const isPrimary = Boolean(data.is_primary);
    if (isPrimary) {
      await repo.clearPrimaryContact(companyId, employee.id, null, client);
    }

    const created = await repo.createContact(
      {
        company_id: companyId,
        employee_id: employee.id,
        contact_name: data.contact_name.trim(),
        relationship: data.relationship,
        mobile: data.mobile.trim(),
        alternate_mobile: data.alternate_mobile ?? null,
        is_primary: isPrimary,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'employee_emergency_contacts',
      entityType: 'EmployeeEmergencyContact',
      entityId: created.id,
      entityName: `${created.contact_name} (${created.relationship})`,
      companyId: created.company_id,
      userId,
      description: `Added emergency contact "${created.contact_name}" for employee #${created.employee_id}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toEmergencyContactDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateEmergencyContact = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await repo.findContactById(id, client);
    if (!existing) throw new NotFoundError(`Emergency contact with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const companyId = Number(existing.company_id);
    if (data.is_primary === true) {
      await repo.clearPrimaryContact(companyId, existing.employee_id, id, client);
    }

    const updated = await repo.updateContact(
      id,
      {
        ...(data.contact_name !== undefined ? { contact_name: data.contact_name.trim() } : {}),
        ...(data.relationship !== undefined ? { relationship: data.relationship } : {}),
        ...(data.mobile !== undefined ? { mobile: data.mobile.trim() } : {}),
        ...(data.alternate_mobile !== undefined ? { alternate_mobile: data.alternate_mobile } : {}),
        ...(data.is_primary !== undefined ? { is_primary: Boolean(data.is_primary) } : {}),
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'employee_emergency_contacts',
      entityType: 'EmployeeEmergencyContact',
      entityId: updated.id,
      entityName: `${updated.contact_name} (${updated.relationship})`,
      companyId: updated.company_id,
      userId,
      description: `Updated emergency contact #${updated.id}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toEmergencyContactDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const setPrimaryEmergencyContact = async (id, userOrId = null, requestContext = null) =>
  updateEmergencyContact(id, { is_primary: true }, userOrId, requestContext);

export const deleteEmergencyContact = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await repo.findContactById(id, client);
    if (!existing) throw new NotFoundError(`Emergency contact with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    await repo.deleteContact(existing.company_id, id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'DELETE',
      module: 'employee_emergency_contacts',
      entityType: 'EmployeeEmergencyContact',
      entityId: existing.id,
      entityName: `${existing.contact_name} (${existing.relationship})`,
      companyId: existing.company_id,
      userId,
      description: `Deleted emergency contact #${existing.id}`,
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
