import { getDatabasePool } from '../../../database/connection.js';
import * as repo from './employeeSalaryHistory.repository.js';
import { toSalaryHistoryDTO, toSalaryHistoriesDTO } from './employeeSalaryHistory.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  verifyEmployeeInCompany,
  roundMoney,
  formatDateOnly,
  previousDateOnly,
} from '../shared/employeeManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const computeSalaryComponents = ({
  basic_salary = 0,
  allowances = 0,
  deductions = 0,
  gross_salary,
  net_salary,
}) => {
  const basic = roundMoney(basic_salary);
  const allow = roundMoney(allowances);
  const ded = roundMoney(deductions);
  const gross = gross_salary !== undefined ? roundMoney(gross_salary) : roundMoney(basic + allow);
  const net = net_salary !== undefined ? roundMoney(net_salary) : roundMoney(gross - ded);

  if (basic < 0 || allow < 0 || ded < 0 || gross < 0 || net < 0) {
    throw new BadRequestError('Salary amounts (including net_salary) cannot be negative');
  }
  return {
    basic_salary: basic,
    allowances: allow,
    deductions: ded,
    gross_salary: gross,
    net_salary: net,
  };
};

export const getSalaryHistory = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await repo.findSalaryHistory({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    salary_history: toSalaryHistoriesDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllSalaryHistory = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rows = await repo.findAllSalaryHistory({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return toSalaryHistoriesDTO(rows);
};

export const getSalaryStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  return repo.getSalaryStats(effectiveCompanyId);
};

export const getSalaryHistoryByEmployee = async (employeeId, user = null) => {
  const pool = getPool();
  const employee = await verifyEmployeeInCompany(pool, employeeId);
  assertTenantAccess(user, employee.company_id);

  const rows = await repo.findSalaryHistoryByEmployeeId(employee.company_id, employee.id, pool);
  return toSalaryHistoriesDTO(rows);
};

export const getCurrentSalaryByEmployee = async (employeeId, user = null) => {
  const pool = getPool();
  const employee = await verifyEmployeeInCompany(pool, employeeId);
  assertTenantAccess(user, employee.company_id);

  const row = await repo.findCurrentSalaryByEmployeeId(employee.company_id, employee.id, pool);
  if (!row) {
    throw new NotFoundError(`No active salary record found for employee #${employeeId}`);
  }
  return toSalaryHistoryDTO(row);
};

export const getSalaryHistoryById = async (id, user = null) => {
  const row = await repo.findSalaryHistoryById(id);
  if (!row) throw new NotFoundError(`Employee salary history with ID ${id} not found`);
  assertTenantAccess(user, row.company_id);
  return toSalaryHistoryDTO(row);
};

export const createSalaryHistory = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const employee = await verifyEmployeeInCompany(client, data.employee_id, requestedCompanyId);
    assertTenantAccess(user, employee.company_id);
    const companyId = Number(employee.company_id);

    const computed = computeSalaryComponents(data);

    if (data.close_previous !== false) {
      const prevEnd = previousDateOnly(data.effective_from);
      await repo.closeOpenPreviousSalaries(
        companyId,
        employee.id,
        prevEnd,
        data.effective_from,
        client
      );
    }

    const created = await repo.createSalaryHistory(
      {
        company_id: companyId,
        employee_id: employee.id,
        salary_type: data.salary_type ?? 'monthly',
        ...computed,
        effective_from: data.effective_from,
        effective_to: data.effective_to ?? null,
        revision_reason: data.revision_reason ?? null,
        created_by: userId,
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'employee_salary_history',
      entityType: 'EmployeeSalaryHistory',
      entityId: created.id,
      entityName: `${created.employee_code} (${created.salary_type}: ${created.net_salary})`,
      companyId: created.company_id,
      userId,
      description: `Recorded salary structure for employee #${created.employee_id} effective ${formatDateOnly(created.effective_from)}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toSalaryHistoryDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateSalaryHistory = async (id, data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await repo.findSalaryHistoryById(id, client);
    if (!existing) throw new NotFoundError(`Employee salary history with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    const nextFrom = data.effective_from ?? formatDateOnly(existing.effective_from);
    const nextTo =
      data.effective_to !== undefined ? data.effective_to : formatDateOnly(existing.effective_to);
    if (nextFrom && nextTo && nextTo < nextFrom) {
      throw new BadRequestError('effective_to must be on or after effective_from');
    }

    const shouldRecompute =
      data.basic_salary !== undefined ||
      data.allowances !== undefined ||
      data.deductions !== undefined ||
      data.gross_salary !== undefined ||
      data.net_salary !== undefined;

    const salaryPayload = shouldRecompute
      ? computeSalaryComponents({
          basic_salary: data.basic_salary ?? existing.basic_salary,
          allowances: data.allowances ?? existing.allowances,
          deductions: data.deductions ?? existing.deductions,
          gross_salary: data.gross_salary,
          net_salary: data.net_salary,
        })
      : {};

    const updated = await repo.updateSalaryHistory(
      id,
      {
        ...(data.salary_type !== undefined ? { salary_type: data.salary_type } : {}),
        ...salaryPayload,
        ...(data.effective_from !== undefined ? { effective_from: data.effective_from } : {}),
        ...(data.effective_to !== undefined ? { effective_to: data.effective_to } : {}),
        ...(data.revision_reason !== undefined ? { revision_reason: data.revision_reason } : {}),
      },
      client
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'UPDATE',
      module: 'employee_salary_history',
      entityType: 'EmployeeSalaryHistory',
      entityId: updated.id,
      entityName: `${updated.employee_code} (${updated.salary_type}: ${updated.net_salary})`,
      companyId: updated.company_id,
      userId,
      description: `Updated salary history #${updated.id}`,
      oldData: existing,
      newData: updated,
      requestContext,
    });

    return toSalaryHistoryDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const deleteSalaryHistory = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await repo.findSalaryHistoryById(id, client);
    if (!existing) throw new NotFoundError(`Employee salary history with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    await repo.deleteSalaryHistory(existing.company_id, id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'DELETE',
      module: 'employee_salary_history',
      entityType: 'EmployeeSalaryHistory',
      entityId: existing.id,
      entityName: `${existing.employee_code} (${existing.salary_type}: ${existing.net_salary})`,
      companyId: existing.company_id,
      userId,
      description: `Deleted salary history #${existing.id}`,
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
