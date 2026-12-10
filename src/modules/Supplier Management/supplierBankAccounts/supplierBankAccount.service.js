import { getDatabasePool } from '../../../database/connection.js';
import * as bankRepo from './supplierBankAccount.repository.js';
import {
  toSupplierBankAccountDTO,
  toSupplierBankAccountsDTO,
} from './supplierBankAccount.mapper.js';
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

export const getSupplierBankAccounts = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await bankRepo.findSupplierBankAccounts({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    bank_accounts: toSupplierBankAccountsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getSupplierBankAccountsBySupplierId = async (supplierId, query = {}, user = null) => {
  const pool = getPool();
  const supplier = await verifySupplierBelongsToCompany(pool, supplierId);
  assertTenantAccess(user, supplier.company_id);

  if (query.company_id || query.companyId) {
    resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  }

  const rows = await bankRepo.findBankAccountsBySupplierId(supplier.id, supplier.company_id);
  return toSupplierBankAccountsDTO(rows);
};

export const getSupplierBankAccountById = async (id, user = null) => {
  const row = await bankRepo.findBankAccountById(id);
  if (!row) {
    throw new NotFoundError(`Supplier bank account with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toSupplierBankAccountDTO(row);
};

export const createSupplierBankAccount = async (data, userOrId = null, requestContext = null) => {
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
      await bankRepo.clearPrimaryBank(companyId, supplier.id, null, client);
    }

    const created = await bankRepo.createSupplierBankAccount(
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
      module: 'supplier_bank_accounts',
      entityType: 'SupplierBankAccount',
      entityId: created.id,
      entityName: `${created.bank_name} (${created.account_number})`,
      companyId: created.company_id,
      userId,
      description: `Added bank account "${created.bank_name}" for supplier #${created.supplier_id}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toSupplierBankAccountDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateSupplierBankAccount = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await bankRepo.findBankAccountById(id, client);
    if (!existing) {
      throw new NotFoundError(`Supplier bank account with ID ${id} not found`);
    }
    assertTenantAccess(user, existing.company_id);

    const nextActive = data.is_active !== undefined ? Boolean(data.is_active) : Boolean(existing.is_active);
    const payload = { ...data };

    if (!nextActive) {
      payload.is_primary = false;
    } else if (data.is_primary) {
      await bankRepo.clearPrimaryBank(existing.company_id, existing.supplier_id, id, client);
    }

    const updated = await bankRepo.updateSupplierBankAccount(id, payload, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'supplier_bank_accounts',
      entityType: 'SupplierBankAccount',
      entityId: updated.id,
      entityName: `${updated.bank_name} (${updated.account_number})`,
      companyId: updated.company_id,
      userId,
      description: `Updated bank account #${updated.id} for supplier #${updated.supplier_id}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toSupplierBankAccountDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const setPrimarySupplierBankAccount = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await bankRepo.findBankAccountById(id, client);
    if (!existing) {
      throw new NotFoundError(`Supplier bank account with ID ${id} not found`);
    }
    assertTenantAccess(user, existing.company_id);

    if (!existing.is_active) {
      throw new BadRequestError('Inactive bank account cannot be set as primary');
    }

    await bankRepo.clearPrimaryBank(existing.company_id, existing.supplier_id, id, client);
    const updated = await bankRepo.updateSupplierBankAccount(id, { is_primary: true }, client);

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'supplier_bank_accounts',
      entityType: 'SupplierBankAccount',
      entityId: updated.id,
      entityName: `${updated.bank_name} (${updated.account_number})`,
      companyId: updated.company_id,
      userId,
      description: `Set bank account #${updated.id} as primary for supplier #${updated.supplier_id}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toSupplierBankAccountDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateSupplierBankAccountStatus = async (
  id,
  isActive,
  userOrId = null,
  requestContext = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await bankRepo.findBankAccountById(id);
  if (!existing) {
    throw new NotFoundError(`Supplier bank account with ID ${id} not found`);
  }
  assertTenantAccess(user, existing.company_id);

  const payload = isActive ? { is_active: true } : { is_active: false, is_primary: false };
  const updated = await bankRepo.updateSupplierBankAccount(id, payload);

  await recordAuditLog({
    action: isActive ? 'ACTIVATE' : 'DEACTIVATE',
    module: 'supplier_bank_accounts',
    entityType: 'SupplierBankAccount',
    entityId: updated.id,
    entityName: `${updated.bank_name} (${updated.account_number})`,
    companyId: updated.company_id,
    userId,
    description: `${isActive ? 'Activated' : 'Deactivated'} bank account #${updated.id}`,
    oldData: existing,
    newData: updated,
    requestContext,
  });

  return toSupplierBankAccountDTO(updated);
};

export const deleteSupplierBankAccount = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await bankRepo.findBankAccountById(id);
  if (!existing) {
    throw new NotFoundError(`Supplier bank account with ID ${id} not found`);
  }
  assertTenantAccess(user, existing.company_id);

  await bankRepo.deleteSupplierBankAccount(id);

  await recordAuditLog({
    action: 'DELETE',
    module: 'supplier_bank_accounts',
    entityType: 'SupplierBankAccount',
    entityId: existing.id,
    entityName: `${existing.bank_name} (${existing.account_number})`,
    companyId: existing.company_id,
    userId,
    description: `Deleted bank account #${existing.id} for supplier #${existing.supplier_id}`,
    oldData: existing,
    newData: null,
    requestContext,
  });

  return true;
};

