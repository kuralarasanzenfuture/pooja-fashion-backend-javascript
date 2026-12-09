import { getDatabasePool } from '../../../database/connection.js';
import * as addressRepo from './customerAddress.repository.js';
import { toCustomerAddressDTO, toCustomerAddressesDTO } from './customerAddress.mapper.js';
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

export const getCustomerAddresses = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await addressRepo.findCustomerAddresses({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    addresses: toCustomerAddressesDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getCustomerAddressesByCustomerId = async (customerId, query = {}, user = null) => {
  const pool = getPool();
  const customer = await verifyCustomerBelongsToCompany(pool, customerId);
  assertTenantAccess(user, customer.company_id);

  if (query.company_id || query.companyId) {
    resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  }

  const rows = await addressRepo.findAddressesByCustomerId(customer.id, customer.company_id);
  return toCustomerAddressesDTO(rows);
};

export const getCustomerAddressById = async (id, user = null) => {
  const row = await addressRepo.findAddressById(id);
  if (!row) {
    throw new NotFoundError(`Customer address with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toCustomerAddressDTO(row);
};

export const createCustomerAddress = async (data, userOrId = null, requestContext = null) => {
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

    if (isActive && data.is_default_billing) {
      await addressRepo.clearDefaultBilling(companyId, customer.id, null, client);
    }
    if (isActive && data.is_default_shipping) {
      await addressRepo.clearDefaultShipping(companyId, customer.id, null, client);
    }

    const created = await addressRepo.createCustomerAddress(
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
      module: 'customer_addresses',
      entityType: 'CustomerAddress',
      entityId: created.id,
      entityName: `${created.city}, ${created.state}`,
      companyId: created.company_id,
      userId,
      description: `Added ${created.address_type} address for customer #${created.customer_id}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toCustomerAddressDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateCustomerAddress = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await addressRepo.findAddressById(id, client);
    if (!existing) {
      throw new NotFoundError(`Customer address with ID ${id} not found`);
    }
    assertTenantAccess(user, existing.company_id);

    const nextActive = data.is_active !== undefined ? Boolean(data.is_active) : Boolean(existing.is_active);
    const updatePayload = { ...data };

    if (!nextActive) {
      updatePayload.is_default_billing = false;
      updatePayload.is_default_shipping = false;
    } else {
      if (data.is_default_billing) {
        await addressRepo.clearDefaultBilling(existing.company_id, existing.customer_id, id, client);
      }
      if (data.is_default_shipping) {
        await addressRepo.clearDefaultShipping(existing.company_id, existing.customer_id, id, client);
      }
    }

    const updated = await addressRepo.updateCustomerAddress(id, updatePayload, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'customer_addresses',
      entityType: 'CustomerAddress',
      entityId: updated.id,
      entityName: `${updated.city}, ${updated.state}`,
      companyId: updated.company_id,
      userId,
      description: `Updated address #${updated.id} for customer #${updated.customer_id}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toCustomerAddressDTO(updated);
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
      throw new NotFoundError(`Customer address with ID ${id} not found`);
    }
    assertTenantAccess(user, existing.company_id);

    if (!existing.is_active) {
      throw new BadRequestError('Inactive address cannot be set as default billing address');
    }

    await addressRepo.clearDefaultBilling(existing.company_id, existing.customer_id, id, client);
    const updated = await addressRepo.updateCustomerAddress(id, { is_default_billing: true }, client);

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'customer_addresses',
      entityType: 'CustomerAddress',
      entityId: updated.id,
      entityName: `${updated.city}, ${updated.state}`,
      companyId: updated.company_id,
      userId,
      description: `Set address #${updated.id} as default billing for customer #${updated.customer_id}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toCustomerAddressDTO(updated);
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
      throw new NotFoundError(`Customer address with ID ${id} not found`);
    }
    assertTenantAccess(user, existing.company_id);

    if (!existing.is_active) {
      throw new BadRequestError('Inactive address cannot be set as default shipping address');
    }

    await addressRepo.clearDefaultShipping(existing.company_id, existing.customer_id, id, client);
    const updated = await addressRepo.updateCustomerAddress(id, { is_default_shipping: true }, client);

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'customer_addresses',
      entityType: 'CustomerAddress',
      entityId: updated.id,
      entityName: `${updated.city}, ${updated.state}`,
      companyId: updated.company_id,
      userId,
      description: `Set address #${updated.id} as default shipping for customer #${updated.customer_id}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toCustomerAddressDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateCustomerAddressStatus = async (id, isActive, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await addressRepo.findAddressById(id);
  if (!existing) {
    throw new NotFoundError(`Customer address with ID ${id} not found`);
  }
  assertTenantAccess(user, existing.company_id);

  const payload = isActive
    ? { is_active: true }
    : { is_active: false, is_default_billing: false, is_default_shipping: false };

  const updated = await addressRepo.updateCustomerAddress(id, payload);

  await recordAuditLog({
    action: isActive ? 'ACTIVATE' : 'DEACTIVATE',
    module: 'customer_addresses',
    entityType: 'CustomerAddress',
    entityId: updated.id,
    entityName: `${updated.city}, ${updated.state}`,
    companyId: updated.company_id,
    userId,
    description: `${isActive ? 'Activated' : 'Deactivated'} address #${updated.id}`,
    oldData: existing,
    newData: updated,
    requestContext,
  });

  return toCustomerAddressDTO(updated);
};

export const deleteCustomerAddress = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await addressRepo.findAddressById(id);
  if (!existing) {
    throw new NotFoundError(`Customer address with ID ${id} not found`);
  }
  assertTenantAccess(user, existing.company_id);

  await addressRepo.deleteCustomerAddress(id);

  await recordAuditLog({
    action: 'DELETE',
    module: 'customer_addresses',
    entityType: 'CustomerAddress',
    entityId: existing.id,
    entityName: `${existing.city}, ${existing.state}`,
    companyId: existing.company_id,
    userId,
    description: `Deleted address #${existing.id} for customer #${existing.customer_id}`,
    oldData: existing,
    newData: null,
    requestContext,
  });

  return true;
};

