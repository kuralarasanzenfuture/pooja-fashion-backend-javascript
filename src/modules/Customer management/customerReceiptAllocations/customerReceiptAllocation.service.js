import { getDatabasePool } from '../../../database/connection.js';
import * as allocRepo from './customerReceiptAllocation.repository.js';
import {
  toCustomerReceiptAllocationDTO,
  toCustomerReceiptAllocationsDTO,
} from './customerReceiptAllocation.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
} from '../shared/customerManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getAllocations = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await allocRepo.findAllocations({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });

  return {
    allocations: toCustomerReceiptAllocationsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllocationsByReceiptId = async (receiptId, query = {}, user = null) => {
  const pool = getPool();
  const receiptRes = await pool.query(`SELECT id, company_id FROM customer_receipts WHERE id = $1`, [
    receiptId,
  ]);
  if (receiptRes.rowCount === 0) {
    throw new NotFoundError(`Customer receipt with ID ${receiptId} not found`);
  }
  const receipt = receiptRes.rows[0];
  assertTenantAccess(user, receipt.company_id);

  if (query.company_id || query.companyId) {
    resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  }

  const rows = await allocRepo.findAllocationsByReceiptId(receipt.id, receipt.company_id);
  return toCustomerReceiptAllocationsDTO(rows);
};

export const getAllocationsBySalesId = async (salesId, query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const rows = await allocRepo.findAllocationsBySalesId(salesId, effectiveCompanyId);
  return toCustomerReceiptAllocationsDTO(rows);
};

export const getAllocationById = async (id, user = null) => {
  const row = await allocRepo.findAllocationById(id);
  if (!row) {
    throw new NotFoundError(`Receipt allocation with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toCustomerReceiptAllocationDTO(row);
};

/**
 * Shared row-locked allocation engine used by both receipts and allocations endpoints.
 */
export const allocateInvoicesToLockedReceiptInTransaction = async (
  client,
  receiptRow,
  allocationsInput = [],
  userId = null
) => {
  if (receiptRow.status !== 'posted') {
    throw new BadRequestError(
      `Cannot allocate invoices to receipt ${receiptRow.receipt_no} with status '${receiptRow.status}'. Only posted receipts can be allocated.`
    );
  }

  const existingAllocated = await allocRepo.getTotalAllocatedForReceipt(receiptRow.id, client);
  const receiptTotal = Number(receiptRow.amount);
  const requestedSum = allocationsInput.reduce((sum, item) => sum + Number(item.allocated_amount), 0);

  if (existingAllocated + requestedSum > receiptTotal + 0.0001) {
    const remaining = Math.max(0, receiptTotal - existingAllocated);
    throw new BadRequestError(
      `Total allocations (${(existingAllocated + requestedSum).toFixed(2)}) exceed receipt amount (${receiptTotal.toFixed(2)}). Available unallocated balance: ${remaining.toFixed(2)}`
    );
  }

  const createdRows = [];
  for (const item of allocationsInput) {
    await allocRepo.validateSalesInvoiceIfPresent(
      client,
      receiptRow.company_id,
      receiptRow.customer_id,
      item.sales_id,
      item.allocated_amount
    );

    const row = await allocRepo.insertAllocation(
      {
        company_id: receiptRow.company_id,
        customer_id: receiptRow.customer_id,
        receipt_id: receiptRow.id,
        sales_id: item.sales_id,
        allocated_amount: item.allocated_amount,
        created_by: userId,
      },
      client
    );
    createdRows.push(row);
  }

  return createdRows;
};

export const allocateReceipt = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const items = Array.isArray(data.allocations)
    ? data.allocations
    : [{ sales_id: data.sales_id, allocated_amount: data.allocated_amount }];

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Lock receipt row to prevent race conditions from concurrent allocation requests
    const receiptRes = await client.query(
      `SELECT * FROM customer_receipts WHERE id = $1 FOR UPDATE`,
      [data.receipt_id]
    );
    if (receiptRes.rowCount === 0) {
      throw new NotFoundError(`Customer receipt with ID ${data.receipt_id} not found`);
    }

    const receiptRow = receiptRes.rows[0];
    assertTenantAccess(user, receiptRow.company_id);

    if (
      requestedCompanyId !== null &&
      requestedCompanyId !== undefined &&
      Number(receiptRow.company_id) !== Number(requestedCompanyId)
    ) {
      throw new BadRequestError(
        `Receipt ${data.receipt_id} does not belong to company ${requestedCompanyId}`
      );
    }

    const createdRows = await allocateInvoicesToLockedReceiptInTransaction(
      client,
      receiptRow,
      items,
      userId
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'customer_receipt_allocations',
      entityType: 'CustomerReceiptAllocation',
      entityId: Number(createdRows[0].id),
      entityName: `${receiptRow.receipt_no} (${createdRows.length} allocation(s))`,
      companyId: receiptRow.company_id,
      userId,
      description: `Allocated receipt ${receiptRow.receipt_no} across ${createdRows.length} sales invoice(s)`,
      oldData: null,
      newData: createdRows,
      requestContext,
    });

    const mapped = toCustomerReceiptAllocationsDTO(createdRows);
    return Array.isArray(data.allocations) ? mapped : mapped[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const deleteAllocation = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await allocRepo.findAllocationById(id);
  if (!existing) {
    throw new NotFoundError(`Receipt allocation with ID ${id} not found`);
  }
  assertTenantAccess(user, existing.company_id);

  await allocRepo.deleteAllocationById(id);

  await recordAuditLog({
    action: 'DELETE',
    module: 'customer_receipt_allocations',
    entityType: 'CustomerReceiptAllocation',
    entityId: existing.id,
    entityName: `${existing.receipt_no || existing.receipt_id} -> Sale#${existing.sales_id}`,
    companyId: existing.company_id,
    userId,
    description: `Removed allocation #${existing.id} from receipt #${existing.receipt_id}`,
    oldData: existing,
    newData: null,
    requestContext,
  });

  return true;
};

