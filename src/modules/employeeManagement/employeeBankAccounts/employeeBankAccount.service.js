import { getDatabasePool } from '../../../database/connection.js';
import * as repo from './employeeBankAccount.repository.js';
import { toEmployeeBankAccountDTO, toEmployeeBankAccountsDTO } from './employeeBankAccount.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  verifyEmployeeInCompany,
  encryptSensitiveValue,
  extractLast4Digits,
} from '../shared/employeeManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getEmployeeBankAccounts = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const revealSensitive = query.reveal === 'true' || query.reveal === true;
  const { rows, total, page, limit } = await repo.findBankAccounts({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    bank_accounts: toEmployeeBankAccountsDTO(rows, { revealSensitive }),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllEmployeeBankAccounts = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const revealSensitive = query.reveal === 'true' || query.reveal === true;
  const rows = await repo.findAllBankAccounts({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toEmployeeBankAccountsDTO(rows, { revealSensitive });
};

export const getEmployeeBankAccountsByEmployee = async (employeeId, query = {}, user = null) => {
  const pool = getPool();
  const employee = await verifyEmployeeInCompany(pool, employeeId);
  assertTenantAccess(user, employee.company_id);

  const revealSensitive = query.reveal === 'true' || query.reveal === true;
  const rows = await repo.findBankAccountsByEmployeeId(employee.company_id, employee.id, pool);
  return toEmployeeBankAccountsDTO(rows, { revealSensitive });
};

export const getEmployeeBankAccountById = async (id, query = {}, user = null) => {
  const row = await repo.findBankAccountById(id);
  if (!row) throw new NotFoundError(`Employee bank account with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);
  const revealSensitive = query.reveal === 'true' || query.reveal === true;
  return toEmployeeBankAccountDTO(row, { revealSensitive });
};

export const createEmployeeBankAccount = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const employee = await verifyEmployeeInCompany(client, data.employee_id, requestedCompanyId);
    assertTenantAccess(user, employee.company_id);
    const companyId = Number(employee.company_id);

    const isActive = data.is_active !== undefined ? Boolean(data.is_active) : true;
    const isPrimary = isActive && Boolean(data.is_primary);
    if (isPrimary) {
      await repo.clearPrimaryBank(companyId, employee.id, null, client);
    }

    const encrypted = encryptSensitiveValue(data.account_number);
    const last4 = extractLast4Digits(data.account_number);

    const created = await repo.createBankAccount(
      {
        company_id: companyId,
        employee_id: employee.id,
        bank_name: data.bank_name.trim(),
        branch_name: data.branch_name ?? null,
        account_holder_name: data.account_holder_name.trim(),
        account_number_encrypted: encrypted,
        account_number_last4: last4,
        account_type: data.account_type ?? 'salary',
        ifsc_code: data.ifsc_code ?? null,
        is_primary: isPrimary,
        is_active: isActive,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'employee_bank_accounts',
      entityType: 'EmployeeBankAccount',
      entityId: created.id,
      entityName: `${created.bank_name} (****${last4 || ''})`,
      companyId: created.company_id,
      userId,
      description: `Added salary/bank account for employee #${created.employee_id}`,
      oldData: null,
      newData: { ...created, account_number_encrypted: '[REDACTED]' },
      requestContext,
    });

    return toEmployeeBankAccountDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateEmployeeBankAccount = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await repo.findBankAccountById(id, client);
    if (!existing) throw new NotFoundError(`Employee bank account with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const companyId = Number(existing.company_id);
    const nextActive = data.is_active !== undefined ? Boolean(data.is_active) : existing.is_active;
    let nextPrimary = data.is_primary !== undefined ? Boolean(data.is_primary) : existing.is_primary;
    if (!nextActive) nextPrimary = false;

    if (nextActive && nextPrimary) {
      await repo.clearPrimaryBank(companyId, existing.employee_id, id, client);
    }

    const payload = {
      is_active: nextActive,
      is_primary: nextPrimary,
    };
    if (data.bank_name !== undefined) payload.bank_name = data.bank_name.trim();
    if (data.branch_name !== undefined) payload.branch_name = data.branch_name;
    if (data.account_holder_name !== undefined) {
      payload.account_holder_name = data.account_holder_name.trim();
    }
    if (data.account_type !== undefined) payload.account_type = data.account_type;
    if (data.ifsc_code !== undefined) payload.ifsc_code = data.ifsc_code;
    if (data.account_number !== undefined) {
      payload.account_number_encrypted = encryptSensitiveValue(data.account_number);
      payload.account_number_last4 = extractLast4Digits(data.account_number);
    }

    const updated = await repo.updateBankAccount(id, payload, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'employee_bank_accounts',
      entityType: 'EmployeeBankAccount',
      entityId: updated.id,
      entityName: `${updated.bank_name} (****${updated.account_number_last4 || ''})`,
      companyId: updated.company_id,
      userId,
      description: `Updated employee bank account #${updated.id}`,
      oldData: { ...existing, account_number_encrypted: '[REDACTED]' },
      newData: { ...updated, account_number_encrypted: '[REDACTED]' },
      requestContext,
    });

    return toEmployeeBankAccountDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const setPrimaryEmployeeBankAccount = async (id, userOrId = null, requestContext = null) =>
  updateEmployeeBankAccount(id, { is_primary: true, is_active: true }, userOrId, requestContext);

export const updateEmployeeBankAccountStatus = async (
  id,
  isActive,
  userOrId = null,
  requestContext = null
) => updateEmployeeBankAccount(id, { is_active: isActive }, userOrId, requestContext);

export const deleteEmployeeBankAccount = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await repo.findBankAccountById(id, client);
    if (!existing) throw new NotFoundError(`Employee bank account with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    await repo.deleteBankAccount(existing.company_id, id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'DELETE',
      module: 'employee_bank_accounts',
      entityType: 'EmployeeBankAccount',
      entityId: existing.id,
      entityName: `${existing.bank_name} (****${existing.account_number_last4 || ''})`,
      companyId: existing.company_id,
      userId,
      description: `Deleted employee bank account #${existing.id}`,
      oldData: { ...existing, account_number_encrypted: '[REDACTED]' },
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
