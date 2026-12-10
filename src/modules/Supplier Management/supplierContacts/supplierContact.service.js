import { getDatabasePool } from '../../../database/connection.js';
import * as contactRepo from './supplierContact.repository.js';
import { toSupplierContactDTO, toSupplierContactsDTO } from './supplierContact.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  verifySupplierBelongsToCompany,
} from '../shared/supplierManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getSupplierContacts = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await contactRepo.findSupplierContacts({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    contacts: toSupplierContactsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getSupplierContactsBySupplierId = async (supplierId, query = {}, user = null) => {
  const pool = getPool();
  const supplier = await verifySupplierBelongsToCompany(pool, supplierId);
  assertTenantAccess(user, supplier.company_id);

  if (query.company_id || query.companyId) {
    resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  }

  const rows = await contactRepo.findContactsBySupplierId(supplier.id, supplier.company_id);
  return toSupplierContactsDTO(rows);
};

export const getSupplierContactById = async (id, user = null) => {
  const row = await contactRepo.findContactById(id);
  if (!row) {
    throw new NotFoundError(`Supplier contact with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toSupplierContactDTO(row);
};

export const createSupplierContact = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const supplier = await verifySupplierBelongsToCompany(client, data.supplier_id, requestedCompanyId);
    assertTenantAccess(user, supplier.company_id);

    const companyId = Number(supplier.company_id);
    const isActive = data.is_active !== undefined ? Boolean(data.is_active) : true;

    if (isActive && data.is_primary) {
      await contactRepo.clearPrimaryContact(companyId, supplier.id, null, client);
    }

    const created = await contactRepo.createSupplierContact(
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
      module: 'supplier_contacts',
      entityType: 'SupplierContact',
      entityId: created.id,
      entityName: created.contact_name,
      companyId: created.company_id,
      userId,
      description: `Added contact person "${created.contact_name}" for supplier #${created.supplier_id}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toSupplierContactDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateSupplierContact = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await contactRepo.findContactById(id, client);
    if (!existing) {
      throw new NotFoundError(`Supplier contact with ID ${id} not found`);
    }
    assertTenantAccess(user, existing.company_id);

    const nextActive = data.is_active !== undefined ? Boolean(data.is_active) : Boolean(existing.is_active);
    const payload = { ...data };

    if (!nextActive) {
      payload.is_primary = false;
    } else if (data.is_primary) {
      await contactRepo.clearPrimaryContact(existing.company_id, existing.supplier_id, id, client);
    }

    const updated = await contactRepo.updateSupplierContact(id, payload, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'supplier_contacts',
      entityType: 'SupplierContact',
      entityId: updated.id,
      entityName: updated.contact_name,
      companyId: updated.company_id,
      userId,
      description: `Updated contact person "${updated.contact_name}" (#${updated.id})`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toSupplierContactDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const setPrimarySupplierContact = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await contactRepo.findContactById(id, client);
    if (!existing) {
      throw new NotFoundError(`Supplier contact with ID ${id} not found`);
    }
    assertTenantAccess(user, existing.company_id);

    if (!existing.is_active) {
      throw new BadRequestError('Inactive contact person cannot be set as primary');
    }

    await contactRepo.clearPrimaryContact(existing.company_id, existing.supplier_id, id, client);
    const updated = await contactRepo.updateSupplierContact(id, { is_primary: true }, client);

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'supplier_contacts',
      entityType: 'SupplierContact',
      entityId: updated.id,
      entityName: updated.contact_name,
      companyId: updated.company_id,
      userId,
      description: `Set contact "${updated.contact_name}" as primary for supplier #${updated.supplier_id}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toSupplierContactDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateSupplierContactStatus = async (id, isActive, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await contactRepo.findContactById(id);
  if (!existing) {
    throw new NotFoundError(`Supplier contact with ID ${id} not found`);
  }
  assertTenantAccess(user, existing.company_id);

  const payload = isActive ? { is_active: true } : { is_active: false, is_primary: false };
  const updated = await contactRepo.updateSupplierContact(id, payload);

  await recordAuditLog({
    action: isActive ? 'ACTIVATE' : 'DEACTIVATE',
    module: 'supplier_contacts',
    entityType: 'SupplierContact',
    entityId: updated.id,
    entityName: updated.contact_name,
    companyId: updated.company_id,
    userId,
    description: `${isActive ? 'Activated' : 'Deactivated'} contact "${updated.contact_name}"`,
    oldData: existing,
    newData: updated,
    requestContext,
  });

  return toSupplierContactDTO(updated);
};

export const deleteSupplierContact = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await contactRepo.findContactById(id);
  if (!existing) {
    throw new NotFoundError(`Supplier contact with ID ${id} not found`);
  }
  assertTenantAccess(user, existing.company_id);

  await contactRepo.deleteSupplierContact(id);

  await recordAuditLog({
    action: 'DELETE',
    module: 'supplier_contacts',
    entityType: 'SupplierContact',
    entityId: existing.id,
    entityName: existing.contact_name,
    companyId: existing.company_id,
    userId,
    description: `Deleted contact "${existing.contact_name}" for supplier #${existing.supplier_id}`,
    oldData: existing,
    newData: null,
    requestContext,
  });

  return true;
};

