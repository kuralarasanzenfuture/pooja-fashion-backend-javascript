import { getDatabasePool } from '../../../database/connection.js';
import * as addressRepo from './supplierAddress.repository.js';
import { toSupplierAddressDTO, toSupplierAddressesDTO } from './supplierAddress.mapper.js';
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

export const getSupplierAddresses = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await addressRepo.findSupplierAddresses({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    addresses: toSupplierAddressesDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getSupplierAddressesBySupplierId = async (supplierId, query = {}, user = null) => {
  const pool = getPool();
  const supplier = await verifySupplierBelongsToCompany(pool, supplierId);
  assertTenantAccess(user, supplier.company_id);

  if (query.company_id || query.companyId) {
    resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  }

  const rows = await addressRepo.findAddressesBySupplierId(supplier.id, supplier.company_id);
  return toSupplierAddressesDTO(rows);
};

export const getSupplierAddressById = async (id, user = null) => {
  const row = await addressRepo.findAddressById(id);
  if (!row) {
    throw new NotFoundError(`Supplier address with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toSupplierAddressDTO(row);
};

export const createSupplierAddress = async (data, userOrId = null, requestContext = null) => {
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

    if (isActive && data.is_default_billing) {
      await addressRepo.clearDefaultBilling(companyId, supplier.id, null, client);
    }
    if (isActive && data.is_default_shipping) {
      await addressRepo.clearDefaultShipping(companyId, supplier.id, null, client);
    }

    const created = await addressRepo.createSupplierAddress(
      {
        ...data,
        company_id: companyId,
        is_default_billing: isActive ? Boolean(data.is_default_billing) : false,
        is_default_shipping: isActive ? Boolean(data.is_default_shipping) : false,
        is_active: isActive,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'supplier_addresses',
      entityType: 'SupplierAddress',
      entityId: created.id,
      entityName: `${created.address_type} (${created.city || created.address_line1})`,
      companyId: created.company_id,
      userId,
      description: `Added ${created.address_type} address for supplier #${created.supplier_id}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toSupplierAddressDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateSupplierAddress = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await addressRepo.findAddressById(id, client);
    if (!existing) {
      throw new NotFoundError(`Supplier address with ID ${id} not found`);
    }
    assertTenantAccess(user, existing.company_id);

    const nextActive = data.is_active !== undefined ? Boolean(data.is_active) : Boolean(existing.is_active);
    const updatePayload = { ...data };

    if (!nextActive) {
      updatePayload.is_default_billing = false;
      updatePayload.is_default_shipping = false;
    } else {
      if (data.is_default_billing) {
        await addressRepo.clearDefaultBilling(existing.company_id, existing.supplier_id, id, client);
      }
      if (data.is_default_shipping) {
        await addressRepo.clearDefaultShipping(existing.company_id, existing.supplier_id, id, client);
      }
    }

    const updated = await addressRepo.updateSupplierAddress(id, updatePayload, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'supplier_addresses',
      entityType: 'SupplierAddress',
      entityId: updated.id,
      entityName: `${updated.address_type} (${updated.city || updated.address_line1})`,
      companyId: updated.company_id,
      userId,
      description: `Updated address #${updated.id} for supplier #${updated.supplier_id}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toSupplierAddressDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const setDefaultBillingAddress = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await addressRepo.findAddressById(id, client);
    if (!existing) {
      throw new NotFoundError(`Supplier address with ID ${id} not found`);
    }
    assertTenantAccess(user, existing.company_id);

    if (!existing.is_active) {
      throw new BadRequestError('Inactive address cannot be set as default billing address');
    }

    await addressRepo.clearDefaultBilling(existing.company_id, existing.supplier_id, id, client);
    const updated = await addressRepo.updateSupplierAddress(id, { is_default_billing: true }, client);

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'supplier_addresses',
      entityType: 'SupplierAddress',
      entityId: updated.id,
      entityName: `${updated.address_type} (${updated.city || updated.address_line1})`,
      companyId: updated.company_id,
      userId,
      description: `Set address #${updated.id} as default billing for supplier #${updated.supplier_id}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toSupplierAddressDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const setDefaultShippingAddress = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await addressRepo.findAddressById(id, client);
    if (!existing) {
      throw new NotFoundError(`Supplier address with ID ${id} not found`);
    }
    assertTenantAccess(user, existing.company_id);

    if (!existing.is_active) {
      throw new BadRequestError('Inactive address cannot be set as default shipping address');
    }

    await addressRepo.clearDefaultShipping(existing.company_id, existing.supplier_id, id, client);
    const updated = await addressRepo.updateSupplierAddress(id, { is_default_shipping: true }, client);

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'supplier_addresses',
      entityType: 'SupplierAddress',
      entityId: updated.id,
      entityName: `${updated.address_type} (${updated.city || updated.address_line1})`,
      companyId: updated.company_id,
      userId,
      description: `Set address #${updated.id} as default shipping for supplier #${updated.supplier_id}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toSupplierAddressDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateSupplierAddressStatus = async (id, isActive, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await addressRepo.findAddressById(id);
  if (!existing) {
    throw new NotFoundError(`Supplier address with ID ${id} not found`);
  }
  assertTenantAccess(user, existing.company_id);

  const payload = isActive
    ? { is_active: true }
    : { is_active: false, is_default_billing: false, is_default_shipping: false };

  const updated = await addressRepo.updateSupplierAddress(id, payload);

  await recordAuditLog({
    action: isActive ? 'ACTIVATE' : 'DEACTIVATE',
    module: 'supplier_addresses',
    entityType: 'SupplierAddress',
    entityId: updated.id,
    entityName: `${updated.address_type} (${updated.city || updated.address_line1})`,
    companyId: updated.company_id,
    userId,
    description: `${isActive ? 'Activated' : 'Deactivated'} address #${updated.id}`,
    oldData: existing,
    newData: updated,
    requestContext,
  });

  return toSupplierAddressDTO(updated);
};

export const deleteSupplierAddress = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await addressRepo.findAddressById(id);
  if (!existing) {
    throw new NotFoundError(`Supplier address with ID ${id} not found`);
  }
  assertTenantAccess(user, existing.company_id);

  await addressRepo.deleteSupplierAddress(id);

  await recordAuditLog({
    action: 'DELETE',
    module: 'supplier_addresses',
    entityType: 'SupplierAddress',
    entityId: existing.id,
    entityName: `${existing.address_type} (${existing.city || existing.address_line1})`,
    companyId: existing.company_id,
    userId,
    description: `Deleted address #${existing.id} for supplier #${existing.supplier_id}`,
    oldData: existing,
    newData: null,
    requestContext,
  });

  return true;
};

