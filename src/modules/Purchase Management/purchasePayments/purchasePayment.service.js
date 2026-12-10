import { getDatabasePool } from '../../../database/connection.js';
import * as paymentRepo from './purchasePayment.repository.js';
import * as allocRepo from '../purchasePaymentAllocations/purchasePaymentAllocation.repository.js';
import * as invoiceRepo from '../purchaseInvoices/purchaseInvoice.repository.js';
import {
  allocateInvoicesToLockedPaymentInTransaction,
  syncPurchaseInvoicePaymentStatusInTransaction,
} from '../purchasePaymentAllocations/purchasePaymentAllocation.service.js';
import { toPurchasePaymentAllocationsDTO } from '../purchasePaymentAllocations/purchasePaymentAllocation.mapper.js';
import { PURCHASE_PAYMENT_STATUSES } from './purchasePayment.types.js';
import { toPurchasePaymentDTO, toPurchasePaymentsDTO } from './purchasePayment.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  resolveBranchForCompany,
  verifyCompanyExists,
  verifySupplierBelongsToCompany,
  normalizeUpperCode,
  generateNextPrefixedCode,
} from '../shared/purchaseManagement.utils.js';
import { postSupplierLedgerEntryInTransaction } from '../../Supplier Management/supplierTransactions/supplierTransaction.service.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

export const getPurchasePayments = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await paymentRepo.findPurchasePayments({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    purchase_payments: toPurchasePaymentsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getPurchasePaymentStats = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const raw = await paymentRepo.findPurchasePaymentStats(effectiveCompanyId, query.branch_id || null);
  return {
    total_payments: Number(raw.total_payments || 0),
    posted_payments: Number(raw.posted_payments || 0),
    draft_payments: Number(raw.draft_payments || 0),
    cancelled_payments: Number(raw.cancelled_payments || 0),
    total_paid_amount: Number(raw.total_paid_amount || 0),
  };
};

export const getPurchasePaymentsBySupplier = async (supplierId, query = {}, user = null) => {
  const pool = getPool();
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const supplier = await verifySupplierBelongsToCompany(pool, supplierId, effectiveCompanyId);
  assertTenantAccess(user, supplier.company_id);

  const rows = await paymentRepo.findPurchasePaymentsBySupplierId(supplier.company_id, supplier.id);
  return toPurchasePaymentsDTO(rows);
};

export const getPurchasePaymentAllocations = async (paymentId, user = null) => {
  const existing = await paymentRepo.findPurchasePaymentById(paymentId);
  if (!existing) {
    throw new NotFoundError(`Purchase payment with ID ${paymentId} not found`);
  }
  assertTenantAccess(user, existing.company_id);
  const allocations = await allocRepo.findAllocationsByPaymentId(existing.company_id, existing.id);
  return toPurchasePaymentAllocationsDTO(allocations);
};

export const getPurchasePaymentById = async (id, user = null) => {
  const row = await paymentRepo.findPurchasePaymentById(id);
  if (!row) {
    throw new NotFoundError(`Purchase payment with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  const allocations = await allocRepo.findAllocationsByPaymentId(row.company_id, row.id);
  return toPurchasePaymentDTO({ ...row, allocations });
};

export const createPurchasePayment = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const companyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  if (!companyId) {
    throw new BadRequestError('Company ID is required to create purchase payment');
  }

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await verifyCompanyExists(client, companyId);

    const branchId = await resolveBranchForCompany(client, companyId, data.branch_id, user);
    await verifySupplierBelongsToCompany(client, data.supplier_id, companyId);

    let paymentNumber;
    if (data.payment_number) {
      paymentNumber = normalizeUpperCode(data.payment_number);
      const dup = await paymentRepo.existsByPaymentNumber(
        companyId,
        branchId,
        paymentNumber,
        client
      );
      if (dup) {
        throw new ConflictError(
          `Payment number '${paymentNumber}' already exists in branch #${branchId}`
        );
      }
    } else {
      paymentNumber = await generateNextPrefixedCode(
        client,
        'purchase_payments',
        'payment_number',
        companyId,
        'PP-',
        5
      );
    }

    const status = data.status || PURCHASE_PAYMENT_STATUSES.POSTED;
    const isPosted = status === PURCHASE_PAYMENT_STATUSES.POSTED;

    const paymentId = await paymentRepo.createPurchasePayment(
      {
        company_id: companyId,
        branch_id: branchId,
        supplier_id: data.supplier_id,
        payment_number: paymentNumber,
        payment_date: data.payment_date,
        payment_method: data.payment_method,
        amount: data.amount,
        reference_number: data.reference_number,
        bank_account_id: data.bank_account_id,
        status,
        notes: data.notes,
        created_by: userId,
        posted_by: isPosted ? userId : null,
        posted_at: isPosted ? new Date().toISOString() : null,
      },
      client
    );

    if (isPosted) {
      await postSupplierLedgerEntryInTransaction(
        client,
        {
          company_id: companyId,
          branch_id: branchId,
          supplier_id: data.supplier_id,
          transaction_date: data.payment_date || null,
          transaction_type: 'payment',
          reference_type: 'purchase_payment',
          reference_id: paymentId,
          reference_no: paymentNumber,
          debit_amount: Number(data.amount),
          credit_amount: 0,
          description:
            data.notes || `Supplier payment ${paymentNumber} (${data.payment_method})`,
        },
        user,
        userId
      );
    }

    let createdAllocations = [];
    if (isPosted && Array.isArray(data.allocations) && data.allocations.length > 0) {
      const lockedPayment = await paymentRepo.lockPurchasePaymentById(paymentId, client);
      createdAllocations = await allocateInvoicesToLockedPaymentInTransaction(
        client,
        lockedPayment,
        data.allocations
      );
    }

    const reloaded = await paymentRepo.findPurchasePaymentById(paymentId, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'purchase_payments',
      entityType: 'PurchasePayment',
      entityId: reloaded.id,
      entityName: `${reloaded.payment_number} (₹${reloaded.amount})`,
      companyId: reloaded.company_id,
      userId,
      description: `Recorded ${reloaded.status} purchase payment ${reloaded.payment_number} for ₹${reloaded.amount}`,
      oldData: null,
      newData: { ...reloaded, allocations: createdAllocations },
      requestContext,
    });

    return toPurchasePaymentDTO({ ...reloaded, allocations: createdAllocations });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const postPurchasePayment = async (
  id,
  data = {},
  userOrId = null,
  requestContext = null
) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await paymentRepo.lockPurchasePaymentById(id, client);
    if (!locked) throw new NotFoundError(`Purchase payment with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status !== PURCHASE_PAYMENT_STATUSES.DRAFT) {
      throw new BadRequestError(`Only draft payments can be posted (status: '${locked.status}')`);
    }

    await client.query(
      `
        UPDATE purchase_payments
        SET status = 'posted',
            posted_by = $1,
            posted_at = NOW()
        WHERE id = $2
      `,
      [userId, locked.id]
    );

    const postedPayment = await paymentRepo.lockPurchasePaymentById(locked.id, client);

    await postSupplierLedgerEntryInTransaction(
      client,
      {
        company_id: postedPayment.company_id,
        branch_id: postedPayment.branch_id,
        supplier_id: postedPayment.supplier_id,
        transaction_date: postedPayment.payment_date,
        transaction_type: 'payment',
        reference_type: 'purchase_payment',
        reference_id: postedPayment.id,
        reference_no: postedPayment.payment_number,
        debit_amount: Number(postedPayment.amount),
        credit_amount: 0,
        description:
          postedPayment.notes ||
          `Supplier payment ${postedPayment.payment_number} (${postedPayment.payment_method})`,
      },
      user,
      userId
    );

    if (Array.isArray(data.allocations) && data.allocations.length > 0) {
      await allocateInvoicesToLockedPaymentInTransaction(client, postedPayment, data.allocations);
    }

    const reloaded = await paymentRepo.findPurchasePaymentById(id, client);
    const allocations = await allocRepo.findAllocationsByPaymentId(reloaded.company_id, reloaded.id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'POST',
      module: 'purchase_payments',
      entityType: 'PurchasePayment',
      entityId: reloaded.id,
      entityName: reloaded.payment_number,
      companyId: reloaded.company_id,
      userId,
      description: `Posted purchase payment ${reloaded.payment_number} to supplier ledger`,
      oldData: locked,
      newData: { ...reloaded, allocations },
      requestContext,
    });

    return toPurchasePaymentDTO({ ...reloaded, allocations });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const cancelPurchasePayment = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const locked = await paymentRepo.lockPurchasePaymentById(id, client);
    if (!locked) throw new NotFoundError(`Purchase payment with ID ${id} not found`);
    assertTenantAccess(user, locked.company_id);

    if (locked.status === PURCHASE_PAYMENT_STATUSES.CANCELLED) {
      throw new BadRequestError('Purchase payment is already cancelled');
    }

    const existingAllocs = await allocRepo.findAllocationsByPaymentId(
      locked.company_id,
      locked.id,
      client
    );
    const affectedInvoiceIds = existingAllocs.map((a) => Number(a.purchase_invoice_id));

    await client.query(
      'DELETE FROM purchase_payment_allocations WHERE company_id = $1 AND purchase_payment_id = $2',
      [locked.company_id, locked.id]
    );

    await client.query(`UPDATE purchase_payments SET status = 'cancelled' WHERE id = $1`, [
      locked.id,
    ]);

    for (const invoiceId of affectedInvoiceIds) {
      const lockedInv = await invoiceRepo.lockPurchaseInvoiceById(invoiceId, client);
      if (lockedInv) {
        await syncPurchaseInvoicePaymentStatusInTransaction(
          client,
          locked.company_id,
          lockedInv.id,
          lockedInv.grand_total
        );
      }
    }

    if (locked.status === PURCHASE_PAYMENT_STATUSES.POSTED) {
      await postSupplierLedgerEntryInTransaction(
        client,
        {
          company_id: locked.company_id,
          branch_id: locked.branch_id,
          supplier_id: locked.supplier_id,
          transaction_type: 'adjustment',
          reference_type: 'purchase_payment_cancel',
          reference_id: locked.id,
          reference_no: locked.payment_number,
          debit_amount: 0,
          credit_amount: Number(locked.amount),
          description: `Cancellation reversal of supplier payment ${locked.payment_number}`,
        },
        user,
        userId
      );
    }

    const updated = await paymentRepo.findPurchasePaymentById(id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CANCEL',
      module: 'purchase_payments',
      entityType: 'PurchasePayment',
      entityId: id,
      entityName: updated.payment_number,
      companyId: locked.company_id,
      userId,
      description: `Cancelled purchase payment ${updated.payment_number}`,
      oldData: locked,
      newData: updated,
      requestContext,
    });

    return toPurchasePaymentDTO(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const deletePurchasePayment = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existing = await paymentRepo.findPurchasePaymentById(id, client);
    if (!existing) throw new NotFoundError(`Purchase payment with ID ${id} not found`);
    assertTenantAccess(user, existing.company_id);

    if (existing.status !== PURCHASE_PAYMENT_STATUSES.DRAFT) {
      throw new BadRequestError('Only draft purchase payments can be deleted');
    }

    await paymentRepo.deleteDraftPayment(existing.company_id, id, client);
    await client.query('COMMIT');

    await recordAuditLog({
      action: 'DELETE',
      module: 'purchase_payments',
      entityType: 'PurchasePayment',
      entityId: id,
      entityName: existing.payment_number,
      companyId: existing.company_id,
      userId,
      description: `Deleted draft purchase payment ${existing.payment_number}`,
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
