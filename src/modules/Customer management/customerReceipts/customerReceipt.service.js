import { getDatabasePool } from '../../../database/connection.js';
import * as receiptRepo from './customerReceipt.repository.js';
import * as allocRepo from '../customerReceiptAllocations/customerReceiptAllocation.repository.js';
import { postLedgerEntryInTransaction } from '../customerTransactions/customerTransaction.service.js';
import { allocateInvoicesToLockedReceiptInTransaction } from '../customerReceiptAllocations/customerReceiptAllocation.service.js';
import { RECEIPT_STATUSES } from './customerReceipt.types.js';
import { CUSTOMER_TRANSACTION_TYPES } from '../customerTransactions/customerTransaction.types.js';
import { toCustomerReceiptDTO, toCustomerReceiptsDTO } from './customerReceipt.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  normalizeUpperCode,
  generateNextPrefixedCode,
  verifyCompanyExists,
  verifyCustomerBelongsToCompany,
  verifyBranchBelongsToCompany,
} from '../shared/customerManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getCustomerReceipts = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await receiptRepo.findCustomerReceipts({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });

  return {
    receipts: toCustomerReceiptsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getCustomerReceiptsByCustomerId = async (customerId, query = {}, user = null) => {
  const pool = getPool();
  const customer = await verifyCustomerBelongsToCompany(pool, customerId);
  assertTenantAccess(user, customer.company_id);

  if (query.company_id || query.companyId) {
    resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  }

  const rows = await receiptRepo.findReceiptsByCustomerId(customer.id, customer.company_id);
  return toCustomerReceiptsDTO(rows);
};

export const getCustomerReceiptStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const stats = await receiptRepo.getCustomerReceiptStats(effectiveCompanyId);
  return {
    total_receipts: Number(stats?.total_receipts || 0),
    posted_count: Number(stats?.posted_count || 0),
    draft_count: Number(stats?.draft_count || 0),
    cancelled_count: Number(stats?.cancelled_count || 0),
    total_posted_amount: Number(stats?.total_posted_amount || 0),
  };
};

export const getCustomerReceiptById = async (id, user = null) => {
  const row = await receiptRepo.findCustomerReceiptById(id);
  if (!row) {
    throw new NotFoundError(`Customer receipt with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);

  const allocations = await allocRepo.findAllocationsByReceiptId(row.id, row.company_id);
  return toCustomerReceiptDTO({ ...row, allocations });
};

export const createCustomerReceipt = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);

  const status = data.status || RECEIPT_STATUSES.POSTED;
  if (
    status === RECEIPT_STATUSES.DRAFT &&
    Array.isArray(data.allocations) &&
    data.allocations.length > 0
  ) {
    throw new BadRequestError('Cannot attach invoice allocations while receipt status is draft');
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const customer = await verifyCustomerBelongsToCompany(
      client,
      data.customer_id,
      requestedCompanyId
    );
    assertTenantAccess(user, customer.company_id);

    const companyId = Number(customer.company_id);
    await verifyCompanyExists(client, companyId);

    if (data.branch_id) {
      await verifyBranchBelongsToCompany(client, data.branch_id, companyId);
    }

    let receiptNo;
    if (data.receipt_no) {
      receiptNo = normalizeUpperCode(data.receipt_no);
      const duplicate = await receiptRepo.existsByReceiptNo(companyId, receiptNo, client);
      if (duplicate) {
        throw new ConflictError(`Receipt number '${receiptNo}' already exists in this company`);
      }
    } else {
      receiptNo = await generateNextPrefixedCode(
        client,
        'customer_receipts',
        'receipt_no',
        companyId,
        'CR-',
        5
      );
    }

    const created = await receiptRepo.createCustomerReceipt(
      {
        ...data,
        company_id: companyId,
        receipt_no: receiptNo,
        status,
        created_by: userId,
      },
      client
    );

    if (status === RECEIPT_STATUSES.POSTED) {
      await postLedgerEntryInTransaction(
        client,
        {
          company_id: companyId,
          branch_id: created.branch_id,
          customer_id: created.customer_id,
          transaction_date: created.receipt_date,
          transaction_type: CUSTOMER_TRANSACTION_TYPES.RECEIPT,
          reference_type: 'customer_receipt',
          reference_id: created.id,
          reference_no: created.receipt_no,
          debit_amount: 0,
          credit_amount: created.amount,
          description:
            created.notes ||
            `Payment collected via ${created.payment_method} (${created.receipt_no})`,
        },
        userId
      );
    }

    let createdAllocations = [];
    if (Array.isArray(data.allocations) && data.allocations.length > 0) {
      const lockedReceipt = await receiptRepo.lockCustomerReceiptById(created.id, client);
      createdAllocations = await allocateInvoicesToLockedReceiptInTransaction(
        client,
        lockedReceipt,
        data.allocations,
        userId
      );
    }

    const reloaded = await receiptRepo.findCustomerReceiptById(created.id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'customer_receipts',
      entityType: 'CustomerReceipt',
      entityId: reloaded.id,
      entityName: `${reloaded.receipt_no} (₹${reloaded.amount})`,
      companyId: reloaded.company_id,
      userId,
      description: `Recorded ${reloaded.status} customer receipt ${reloaded.receipt_no} for ₹${reloaded.amount} (${reloaded.payment_method})`,
      oldData: null,
      newData: { ...reloaded, allocations: createdAllocations },
      requestContext,
    });

    return toCustomerReceiptDTO({ ...reloaded, allocations: createdAllocations });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const postCustomerReceipt = async (id, data = {}, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const lockedReceipt = await receiptRepo.lockCustomerReceiptById(id, client);
    if (!lockedReceipt) {
      throw new NotFoundError(`Customer receipt with ID ${id} not found`);
    }
    assertTenantAccess(user, lockedReceipt.company_id);

    if (lockedReceipt.status !== RECEIPT_STATUSES.DRAFT) {
      throw new BadRequestError(
        `Receipt ${lockedReceipt.receipt_no} has status '${lockedReceipt.status}' and cannot be posted`
      );
    }

    const posted = await receiptRepo.markReceiptPosted(id, userId, client);

    await postLedgerEntryInTransaction(
      client,
      {
        company_id: posted.company_id,
        branch_id: posted.branch_id,
        customer_id: posted.customer_id,
        transaction_date: posted.receipt_date,
        transaction_type: CUSTOMER_TRANSACTION_TYPES.RECEIPT,
        reference_type: 'customer_receipt',
        reference_id: posted.id,
        reference_no: posted.receipt_no,
        debit_amount: 0,
        credit_amount: posted.amount,
        description:
          posted.notes ||
          `Payment collected via ${posted.payment_method} (${posted.receipt_no})`,
      },
      userId
    );

    let createdAllocations = [];
    if (Array.isArray(data.allocations) && data.allocations.length > 0) {
      createdAllocations = await allocateInvoicesToLockedReceiptInTransaction(
        client,
        { ...lockedReceipt, status: RECEIPT_STATUSES.POSTED },
        data.allocations,
        userId
      );
    }

    const reloaded = await receiptRepo.findCustomerReceiptById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'APPROVE',
      module: 'customer_receipts',
      entityType: 'CustomerReceipt',
      entityId: reloaded.id,
      entityName: reloaded.receipt_no,
      companyId: reloaded.company_id,
      userId,
      description: `Posted draft receipt ${reloaded.receipt_no} to customer ledger`,
      oldData: lockedReceipt,
      newData: reloaded,
      requestContext,
    });

    return toCustomerReceiptDTO({ ...reloaded, allocations: createdAllocations });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const cancelCustomerReceipt = async (id, data = {}, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const lockedReceipt = await receiptRepo.lockCustomerReceiptById(id, client);
    if (!lockedReceipt) {
      throw new NotFoundError(`Customer receipt with ID ${id} not found`);
    }
    assertTenantAccess(user, lockedReceipt.company_id);

    if (
      lockedReceipt.status === RECEIPT_STATUSES.CANCELLED ||
      lockedReceipt.status === RECEIPT_STATUSES.REVERSED
    ) {
      throw new BadRequestError(`Receipt ${lockedReceipt.receipt_no} is already ${lockedReceipt.status}`);
    }

    const existingAllocs = await allocRepo.findAllocationsByReceiptId(id, lockedReceipt.company_id, client);
    if (existingAllocs.length > 0) {
      if (!data.release_allocations) {
        throw new BadRequestError(
          `Receipt ${lockedReceipt.receipt_no} has ${existingAllocs.length} invoice allocation(s). Pass release_allocations=true or remove allocations before cancelling.`
        );
      }
      await allocRepo.deleteAllocationsByReceiptId(id, client);
    }

    const reason = data.cancellation_reason || 'Receipt cancelled';
    const cancelled = await receiptRepo.markReceiptCancelled(id, userId, reason, client);

    if (lockedReceipt.status === RECEIPT_STATUSES.POSTED) {
      await postLedgerEntryInTransaction(
        client,
        {
          company_id: lockedReceipt.company_id,
          branch_id: lockedReceipt.branch_id,
          customer_id: lockedReceipt.customer_id,
          transaction_type: CUSTOMER_TRANSACTION_TYPES.ADJUSTMENT,
          reference_type: 'customer_receipt_cancellation',
          reference_id: lockedReceipt.id,
          reference_no: lockedReceipt.receipt_no,
          debit_amount: lockedReceipt.amount,
          credit_amount: 0,
          description: `Cancellation of receipt ${lockedReceipt.receipt_no}: ${reason}`,
        },
        userId
      );
    }

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CANCEL',
      module: 'customer_receipts',
      entityType: 'CustomerReceipt',
      entityId: cancelled.id,
      entityName: cancelled.receipt_no,
      companyId: cancelled.company_id,
      userId,
      description: `Cancelled receipt ${cancelled.receipt_no} (${reason})`,
      oldData: lockedReceipt,
      newData: cancelled,
      requestContext,
    });

    return toCustomerReceiptDTO(cancelled);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const deleteCustomerReceipt = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const existing = await receiptRepo.findCustomerReceiptById(id);
  if (!existing) {
    throw new NotFoundError(`Customer receipt with ID ${id} not found`);
  }
  assertTenantAccess(user, existing.company_id);

  if (existing.status !== RECEIPT_STATUSES.DRAFT) {
    throw new BadRequestError(
      `Posted or cancelled receipts cannot be deleted directly. Use cancellation/reversal instead.`
    );
  }

  await receiptRepo.deleteDraftReceipt(id);

  await recordAuditLog({
    action: 'DELETE',
    module: 'customer_receipts',
    entityType: 'CustomerReceipt',
    entityId: existing.id,
    entityName: existing.receipt_no,
    companyId: existing.company_id,
    userId,
    description: `Deleted draft receipt ${existing.receipt_no}`,
    oldData: existing,
    newData: null,
    requestContext,
  });

  return true;
};

