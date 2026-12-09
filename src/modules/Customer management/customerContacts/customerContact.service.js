import { getDatabasePool } from '../../../database/connection.js';
import * as contactRepo from './customerContact.repository.js';
import { toCustomerContactDTO, toCustomerContactsDTO } from './customerContact.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  verifyCustomerBelongsToCompany,
} from '../shared/customerManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getCustomerContacts = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await contactRepo.findCustomerContacts({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    contacts: toCustomerContactsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getCustomerContactsByCustomerId = async (customerId, query = {}, user = null) => {
  const pool = getPool();
  const customer = await verifyCustomerBelongsToCompany(pool, customerId);
  assertTenantAccess(user, customer.company_id);

  if (query.company_id || query.companyId) {
    resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  }

  const rows = await contactRepo.findContactsByCustomerId(customer.id, customer.company_id);
  return toCustomerContactsDTO(rows);
};

export const getCustomerContactById = async (id, user = null) => {
  const row = await contactRepo.findContactById(id);
  if (!row) {
    throw new NotFoundError(`Customer contact with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toCustomerContactDTO(row);
};

export const createCustomerContact = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const customer = await verifyCustomerBelongsToCompany(client, data.customer_id, requestedCompanyId);
    assertTenantAccess(user, customer.company_id);

    const companyId = Number(customer.company_id);
    const isActive = data.is_active !== undefined ? Boolean(data.is_active) : true;

    if (isActive && data.is_primary) {
      await contactRepo.clearPrimaryContact(companyId, customer.id, null, client);
    }

    const created = await contactRepo.createCustomerContact(
      {
        ...data,
        company_id: companyId,
        is_primary: isActive ? Boolean(data.is_primary) : false,
        is_active: isActive,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'customer_contacts',
      entityType: 'CustomerContact',
      entityId: created.id,
      entityName: created.contact_name,
      companyId: created.company_id,
      userId,
      description: `Added contact person "${created.contact_name}" for customer #${created.customer_id}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toCustomerContactDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateCustomerContact = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await contactRepo.findContactById(id, client);
    if (!existing) {
      throw new NotFoundError(`Customer contact with ID ${id} not found`);
    }
    assertTenantAccess(user, existing.company_id);

    const nextActive = data.is_active !== undefined ? Boolean(data.is_active) : Boolean(existing.is_active);
    const payload = { ...data };

    if (!nextActive) {
      payload.is_primary = false;
    } else if (data.is_primary) {
      await contactRepo.clearPrimaryContact(existing.company_id, existing.customer_id, id, client);
    }

    const updated = await contactRepo.updateCustomerContact(id, payload, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'customer_contacts',
      entityType: 'CustomerContact',
      entityId: updated.id,
      entityName: updated.contact_name,
      companyId: updated.company_id,
      userId,
      description: `Updated contact person "${updated.contact_name}" (#${updated.id})`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toCustomerContactDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const setPrimaryCustomerContact = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await contactRepo.findContactById(id, client);
    if (!existing) {
      throw new NotFoundError(`Customer contact with ID ${id} not found`);
    }
    assertTenantAccess(user, existing.company_id);

    if (!existing.is_active) {
      throw new BadRequestError('Inactive contact person cannot be set as primary');
    }

    await contactRepo.clearPrimaryContact(existing.company_id, existing.customer_id, id, client);
    const updated = await contactRepo.updateCustomerContact(id, { is_primary: true }, client);

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'customer_contacts',
      entityType: 'CustomerContact',
      entityId: updated.id,
      entityName: updated.contact_name,
      companyId: updated.company_id,
      userId,
      description: `Set contact "${updated.contact_name}" as primary for customer #${updated.customer_id}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toCustomerContactDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateCustomerContactStatus = async (id, isActive, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await contactRepo.findContactById(id);
  if (!existing) {
    throw new NotFoundError(`Customer contact with ID ${id} not found`);
  }
  assertTenantAccess(user, existing.company_id);

  const payload = isActive ? { is_active: true } : { is_active: false, is_primary: false };
  const updated = await contactRepo.updateCustomerContact(id, payload);

  await recordAuditLog({
    action: isActive ? 'ACTIVATE' : 'DEACTIVATE',
    module: 'customer_contacts',
    entityType: 'CustomerContact',
    entityId: updated.id,
    entityName: updated.contact_name,
    companyId: updated.company_id,
    userId,
    description: `${isActive ? 'Activated' : 'Deactivated'} contact "${updated.contact_name}"`,
    oldData: existing,
    newData: updated,
    requestContext,
  });

  return toCustomerContactDTO(updated);
};

export const deleteCustomerContact = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await contactRepo.findContactById(id);
  if (!existing) {
    throw new NotFoundError(`Customer contact with ID ${id} not found`);
  }
  assertTenantAccess(user, existing.company_id);

  await contactRepo.deleteCustomerContact(id);

  await recordAuditLog({
    action: 'DELETE',
    module: 'customer_contacts',
    entityType: 'CustomerContact',
    entityId: existing.id,
    entityName: existing.contact_name,
    companyId: existing.company_id,
    userId,
    description: `Deleted contact "${existing.contact_name}" for customer #${existing.customer_id}`,
    oldData: existing,
    newData: null,
    requestContext,
  });

  return true;
};

