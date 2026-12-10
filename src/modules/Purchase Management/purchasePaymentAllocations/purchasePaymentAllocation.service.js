import { getDatabasePool } from '../../../database/connection.js';
import * as allocRepo from './purchasePaymentAllocation.repository.js';
import * as invoiceRepo from '../purchaseInvoices/purchaseInvoice.repository.js';
import {
  toPurchasePaymentAllocationDTO,
  toPurchasePaymentAllocationsDTO,
} from './purchasePaymentAllocation.mapper.js';
import { formatPaginationMeta } from '../../../shared/utils/pagination.js';
import { recordAuditLog } from '../../auditLogs/auditLog.service.js';
import BadRequestError from '../../../shared/errors/BadRequestError.js';
import ConflictError from '../../../shared/errors/ConflictError.js';
import NotFoundError from '../../../shared/errors/NotFoundError.js';
import {
  resolveEffectiveCompanyId,
  assertTenantAccess,
  resolveActorContext,
  roundMoney,
} from '../shared/purchaseManagement.utils.js';

const getPool = () => {
  const pool = getDatabasePool();
  if (!pool) throw new Error('Database pool has not been initialized');
  return pool;
};

/**
 * Recalculates and updates a purchase invoice's settlement status (`posted` | `partially_paid` | `paid`)
 * after allocations or returns change. Caller must hold a row lock on the invoice.
 */
export const syncPurchaseInvoicePaymentStatusInTransaction = async (
  client,
  companyId,
  invoiceId,
  grandTotal
) => {
  const { paidAmount, returnedAmount } = await invoiceRepo.getInvoiceSettlementTotals(
    companyId,
    invoiceId,
    client
  );
  const totalSettled = roundMoney(paidAmount + returnedAmount);
  const totalDue = roundMoney(Number(grandTotal || 0));

  let nextStatus = 'posted';
  if (totalSettled >= totalDue && totalDue > 0) {
    nextStatus = 'paid';
  } else if (paidAmount > 0) {
    nextStatus = 'partially_paid';
  }

  await client.query(
    `UPDATE purchase_invoices SET status = $1, updated_at = NOW() WHERE id = $2 AND status <> 'cancelled'`,
    [nextStatus, invoiceId]
  );

  return nextStatus;
};

/**
 * Shared row-locked allocation engine used by both purchasePayments and purchasePaymentAllocations.
 */
export const allocateInvoicesToLockedPaymentInTransaction = async (
  client,
  lockedPayment,
  allocations = []
) => {
  if (!lockedPayment) {
    throw new NotFoundError('Purchase payment record not found');
  }
  if (lockedPayment.status !== 'posted') {
    throw new BadRequestError(
      `Only 'posted' purchase payments can be allocated (current status: '${lockedPayment.status}')`
    );
  }

  const companyId = Number(lockedPayment.company_id);
  const paymentAmount = roundMoney(lockedPayment.amount);
  const existingAllocated = roundMoney(
    await allocRepo.getAllocatedTotalForPayment(companyId, lockedPayment.id, client)
  );

  const incomingTotal = roundMoney(
    allocations.reduce((sum, a) => sum + Number(a.allocated_amount || 0), 0)
  );
  const availableOnPayment = roundMoney(paymentAmount - existingAllocated);

  if (incomingTotal > availableOnPayment) {
    throw new BadRequestError(
      `Allocation total (₹${incomingTotal}) exceeds remaining unallocated payment balance (₹${availableOnPayment})`
    );
  }

  const seenInvoiceIds = new Set();
  const created = [];

  for (const alloc of allocations) {
    const invoiceId = Number(alloc.purchase_invoice_id);
    const amount = roundMoney(alloc.allocated_amount);

    if (seenInvoiceIds.has(invoiceId)) {
      throw new BadRequestError(`Duplicate purchase_invoice_id ${invoiceId} in allocation batch`);
    }
    seenInvoiceIds.add(invoiceId);

    const dupPair = await client.query(
      `
        SELECT id FROM purchase_payment_allocations
        WHERE company_id = $1 AND purchase_payment_id = $2 AND purchase_invoice_id = $3
      `,
      [companyId, lockedPayment.id, invoiceId]
    );
    if (dupPair.rowCount > 0) {
      throw new ConflictError(
        `Payment ${lockedPayment.payment_number} already has an allocation against purchase invoice #${invoiceId}`
      );
    }

    const lockedInvoice = await invoiceRepo.lockPurchaseInvoiceById(invoiceId, client);
    if (!lockedInvoice || Number(lockedInvoice.company_id) !== companyId) {
      throw new NotFoundError(`Purchase invoice #${invoiceId} not found in company ${companyId}`);
    }
    if (Number(lockedInvoice.supplier_id) !== Number(lockedPayment.supplier_id)) {
      throw new BadRequestError(
        `Purchase invoice #${invoiceId} belongs to supplier #${lockedInvoice.supplier_id}, not payment supplier #${lockedPayment.supplier_id}`
      );
    }
    if (lockedInvoice.status !== 'posted' && lockedInvoice.status !== 'partially_paid') {
      throw new BadRequestError(
        `Purchase invoice #${invoiceId} cannot accept payment allocation (status: '${lockedInvoice.status}')`
      );
    }

    const { paidAmount, returnedAmount } = await invoiceRepo.getInvoiceSettlementTotals(
      companyId,
      lockedInvoice.id,
      client
    );
    const invoiceBalanceDue = roundMoney(
      Math.max(0, Number(lockedInvoice.grand_total) - paidAmount - returnedAmount)
    );
    if (amount > invoiceBalanceDue) {
      throw new BadRequestError(
        `Allocation (₹${amount}) exceeds balance due (₹${invoiceBalanceDue}) on invoice ${lockedInvoice.invoice_number}`
      );
    }

    const row = await allocRepo.createAllocationRow(
      {
        company_id: companyId,
        purchase_payment_id: lockedPayment.id,
        purchase_invoice_id: lockedInvoice.id,
        allocated_amount: amount,
      },
      client
    );

    await syncPurchaseInvoicePaymentStatusInTransaction(
      client,
      companyId,
      lockedInvoice.id,
      lockedInvoice.grand_total
    );

    created.push(row);
  }

  return created;
};

export const getAllocations = async (query = {}, user = null) => {
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const { rows, total, page, limit } = await allocRepo.findAllocations({
    ...query,
    ...(effectiveCompanyId !== null ? { company_id: effectiveCompanyId } : {}),
  });
  return {
    allocations: toPurchasePaymentAllocationsDTO(rows),
    meta: formatPaginationMeta(total, page, limit),
  };
};

export const getAllocationsByPayment = async (paymentId, query = {}, user = null) => {
  const pool = getPool();
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const pRes = await pool.query('SELECT id, company_id FROM purchase_payments WHERE id = $1', [
    paymentId,
  ]);
  if (pRes.rowCount === 0) {
    throw new NotFoundError(`Purchase payment with ID ${paymentId} not found`);
  }
  const paymentCompanyId = Number(pRes.rows[0].company_id);
  assertTenantAccess(user, paymentCompanyId);
  if (effectiveCompanyId !== null && effectiveCompanyId !== paymentCompanyId) {
    throw new NotFoundError(`Purchase payment #${paymentId} not found in company ${effectiveCompanyId}`);
  }

  const rows = await allocRepo.findAllocationsByPaymentId(paymentCompanyId, Number(paymentId));
  return toPurchasePaymentAllocationsDTO(rows);
};

export const getAllocationsByInvoice = async (invoiceId, query = {}, user = null) => {
  const pool = getPool();
  const effectiveCompanyId = resolveEffectiveCompanyId(user, query.company_id || query.companyId);
  const iRes = await pool.query('SELECT id, company_id FROM purchase_invoices WHERE id = $1', [
    invoiceId,
  ]);
  if (iRes.rowCount === 0) {
    throw new NotFoundError(`Purchase invoice with ID ${invoiceId} not found`);
  }
  const invCompanyId = Number(iRes.rows[0].company_id);
  assertTenantAccess(user, invCompanyId);
  if (effectiveCompanyId !== null && effectiveCompanyId !== invCompanyId) {
    throw new NotFoundError(`Purchase invoice #${invoiceId} not found in company ${effectiveCompanyId}`);
  }

  const rows = await allocRepo.findAllocationsByInvoiceId(invCompanyId, Number(invoiceId));
  return toPurchasePaymentAllocationsDTO(rows);
};

export const getAllocationById = async (id, user = null) => {
  const row = await allocRepo.findAllocationById(id);
  if (!row) {
    throw new NotFoundError(`Purchase payment allocation with ID ${id} not found`);
  }
  assertTenantAccess(user, row.company_id);
  return toPurchasePaymentAllocationDTO(row);
};

export const createAllocation = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const payRes = await client.query(
      'SELECT * FROM purchase_payments WHERE id = $1 FOR UPDATE',
      [data.purchase_payment_id]
    );
    if (payRes.rowCount === 0) {
      throw new NotFoundError(`Purchase payment with ID ${data.purchase_payment_id} not found`);
    }
    const lockedPayment = payRes.rows[0];
    assertTenantAccess(user, lockedPayment.company_id);
    if (requestedCompanyId !== null && Number(lockedPayment.company_id) !== requestedCompanyId) {
      throw new BadRequestError(
        `Purchase payment #${lockedPayment.id} does not belong to company ${requestedCompanyId}`
      );
    }

    const [created] = await allocateInvoicesToLockedPaymentInTransaction(client, lockedPayment, [
      {
        purchase_invoice_id: data.purchase_invoice_id,
        allocated_amount: data.allocated_amount,
      },
    ]);

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'purchase_payment_allocations',
      entityType: 'PurchasePaymentAllocation',
      entityId: created.id,
      entityName: `${created.payment_number} -> ${created.invoice_number}`,
      companyId: created.company_id,
      userId,
      description: `Allocated ₹${created.allocated_amount} of ${created.payment_number} to ${created.invoice_number}`,
      oldData: null,
      newData: created,
      requestContext,
    });

    return toPurchasePaymentAllocationDTO(created);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const bulkAllocate = async (data, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const requestedCompanyId = resolveEffectiveCompanyId(user, data.company_id || data.companyId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const payRes = await client.query(
      'SELECT * FROM purchase_payments WHERE id = $1 FOR UPDATE',
      [data.purchase_payment_id]
    );
    if (payRes.rowCount === 0) {
      throw new NotFoundError(`Purchase payment with ID ${data.purchase_payment_id} not found`);
    }
    const lockedPayment = payRes.rows[0];
    assertTenantAccess(user, lockedPayment.company_id);
    if (requestedCompanyId !== null && Number(lockedPayment.company_id) !== requestedCompanyId) {
      throw new BadRequestError(
        `Purchase payment #${lockedPayment.id} does not belong to company ${requestedCompanyId}`
      );
    }

    const createdList = await allocateInvoicesToLockedPaymentInTransaction(
      client,
      lockedPayment,
      data.allocations
    );

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'CREATE',
      module: 'purchase_payment_allocations',
      entityType: 'PurchasePaymentAllocation',
      entityId: lockedPayment.id,
      entityName: `${lockedPayment.payment_number} bulk allocation`,
      companyId: lockedPayment.company_id,
      userId,
      description: `Allocated ${createdList.length} invoice(s) against payment ${lockedPayment.payment_number}`,
      oldData: null,
      newData: createdList,
      requestContext,
    });

    return toPurchasePaymentAllocationsDTO(createdList);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const deleteAllocation = async (id, userOrId = null, requestContext = null) => {
  const { user, userId } = resolveActorContext(userOrId);
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existing = await allocRepo.findAllocationById(id, client);
    if (!existing) {
      throw new NotFoundError(`Purchase payment allocation with ID ${id} not found`);
    }
    assertTenantAccess(user, existing.company_id);

    const lockedInvoice = await invoiceRepo.lockPurchaseInvoiceById(
      existing.purchase_invoice_id,
      client
    );

    await allocRepo.deleteAllocationById(id, client);

    if (lockedInvoice) {
      await syncPurchaseInvoicePaymentStatusInTransaction(
        client,
        existing.company_id,
        lockedInvoice.id,
        lockedInvoice.grand_total
      );
    }

    await client.query('COMMIT');

    await recordAuditLog({
      action: 'DELETE',
      module: 'purchase_payment_allocations',
      entityType: 'PurchasePaymentAllocation',
      entityId: id,
      entityName: `${existing.payment_number} -> ${existing.invoice_number}`,
      companyId: existing.company_id,
      userId,
      description: `Removed allocation of ₹${existing.allocated_amount} from ${existing.invoice_number}`,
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
